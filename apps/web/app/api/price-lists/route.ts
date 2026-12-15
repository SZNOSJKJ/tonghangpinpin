import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { prisma } from "@core/db";
import { handle, ok, ApiError } from "@core/api";
import { requireRole } from "@core/auth";
import { writeAudit } from "@core/audit";
import { uploadDir, uploadRef } from "@core/storage";

const UPLOAD_DIR = uploadDir("pricelists");
const MAX_BYTES = 20 * 1024 * 1024;
const ALLOWED_EXT = new Set([".txt", ".csv", ".xlsx", ".xls", ".pdf"]);

export const GET = handle(async (req) => {
  const user = await requireRole(["SELLER", "ADMIN"]);
  const url = new URL(req.url);
  const scope = url.searchParams.get("scope") ?? "mine";
  const isAdmin = user.role === "ADMIN";

  const priceLists = await prisma.priceList.findMany({
    where: scope === "review" && isAdmin ? { status: "PENDING" } : { uploadedBy: user.id },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: {
      channel: { select: { id: true, name: true, active: true } },
      forwarder: { select: { id: true, name: true } },
    },
  });

  // 审核列表需要展示是哪个用户提交的
  const uploaderIds = [...new Set(priceLists.map((list) => list.uploadedBy).filter((id): id is string => Boolean(id)))];
  const uploaders = uploaderIds.length
    ? await prisma.user.findMany({ where: { id: { in: uploaderIds } }, select: { id: true, company: true, email: true } })
    : [];
  const uploaderMap = new Map(uploaders.map((item) => [item.id, item]));

  return ok(
    priceLists.map((list) => ({
      id: list.id,
      filePath: list.filePath,
      source: list.source,
      parseStatus: list.parseStatus,
      status: list.status,
      version: list.version,
      effectiveAt: list.effectiveAt.toISOString(),
      createdAt: list.createdAt.toISOString(),
      channel: list.channel,
      forwarder: list.forwarder,
      uploader: list.uploadedBy ? (uploaderMap.get(list.uploadedBy) ?? null) : null,
      parsedJson: list.parsedJson,
    })),
  );
});

export const POST = handle(async (req) => {
  const user = await requireRole(["SELLER", "ADMIN"]);
  const form = await req.formData().catch(() => {
    throw new ApiError(400, "INVALID_FORM", "请使用 multipart/form-data 上传价格表");
  });

  const file = form.get("file");
  const forwarderId = String(form.get("forwarderId") ?? "");
  const channelId = String(form.get("channelId") ?? "");
  if (!(file instanceof File)) throw new ApiError(400, "FILE_REQUIRED", "请选择价格表文件");
  if (!forwarderId) throw new ApiError(422, "FORWARDER_REQUIRED", "请选择价格表对应代理");
  if (file.size > MAX_BYTES) throw new ApiError(413, "FILE_TOO_LARGE", "文件不能超过 20MB");

  const ext = path.extname(file.name).toLowerCase();
  if (!ALLOWED_EXT.has(ext)) {
    throw new ApiError(415, "UNSUPPORTED_FILE_TYPE", "仅支持 TXT / CSV / XLSX / XLS / PDF");
  }

  const forwarder = await prisma.forwarder.findUnique({ where: { id: forwarderId } });
  if (!forwarder) throw new ApiError(422, "FORWARDER_NOT_FOUND", "代理不存在");

  // 价格表按代理上传，渠道留空，由运营审核时关联
  const channel = channelId
    ? await prisma.channel.findUnique({ where: { id: channelId }, include: { country: true, forwarder: true } })
    : null;
  if (channelId && (!channel || !channel.active)) throw new ApiError(422, "CHANNEL_INACTIVE", "渠道不存在或已下线");
  if (channel && channel.forwarderId !== forwarder.id) {
    throw new ApiError(422, "CHANNEL_FORWARDER_MISMATCH", "所选渠道不属于该代理");
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  const fileHash = createHash("sha256").update(bytes).digest("hex");
  const duplicated = await prisma.priceList.findUnique({ where: { fileHash } });
  if (duplicated) {
    throw new ApiError(409, "DUPLICATE_PRICE_LIST", "同一份价格表已上传，请勿重复提交", {
      priceListId: duplicated.id,
    });
  }

  await mkdir(UPLOAD_DIR, { recursive: true });
  const safeName = `${fileHash.slice(0, 12)}-${file.name.replace(/[^\w.\-]/g, "_")}`;
  await writeFile(path.join(UPLOAD_DIR, safeName), bytes);

  // 价格表只做留档与人工审核，不做解析
  const priceList = await prisma.priceList.create({
    data: {
      channelId: channel?.id ?? null,
      forwarderId: forwarder.id,
      filePath: uploadRef("pricelists", safeName),
      fileHash,
      source: user.role === "ADMIN" ? "PLATFORM" : "SELLER",
      parseStatus: "SKIPPED",
      version: 1,
      effectiveAt: new Date(),
      status: "PENDING",
      uploadedBy: user.id,
    },
  });

  await writeAudit({
    actorId: user.id,
    actorRole: user.role,
    action: "PRICE_LIST_UPLOADED",
    targetType: "PriceList",
    targetId: priceList.id,
    detail: {
      channelId: channel?.id ?? null,
      forwarderId: forwarder.id,
      fileHash,
      source: priceList.source,
    },
  });

  return ok(
    {
      priceListId: priceList.id,
      status: priceList.status,
      message: "价格表已提交，等待平台人工审核",
    },
    { status: 201 },
  );
});

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
