import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { prisma } from "@core/db";
import { handle, ok, ApiError } from "@core/api";
import { requireRole } from "@core/auth";
import { parseShipmentFileText } from "@core/shipments/parse";
import { extractShipmentDocument, ShipmentFileError, SHIPMENT_DOCUMENT_EXTENSIONS } from "@core/shipments/extract";

const MAX_BYTES = 20 * 1024 * 1024;

export const POST = handle(async (req) => {
  await requireRole(["SELLER"]);

  const form = await req.formData().catch(() => {
    throw new ApiError(400, "INVALID_FORM", "请使用 multipart/form-data 上传文件");
  });
  const file = form.get("file");
  if (!(file instanceof File)) throw new ApiError(400, "FILE_REQUIRED", "请选择要识别的文件");
  if (file.size > MAX_BYTES) throw new ApiError(413, "FILE_TOO_LARGE", "文件不能超过 20MB");

  const ext = path.extname(file.name).toLowerCase();
  if (!SHIPMENT_DOCUMENT_EXTENSIONS.has(ext)) {
    throw new ApiError(415, "UNSUPPORTED_FILE_TYPE", "仅支持 TXT / CSV / Excel / PDF / PNG / JPG 图片");
  }

  const [forwarders, channels, receivingCities, destinationCities, ports, warehouses] = await Promise.all([
    prisma.forwarder.findMany({ where: { status: "APPROVED" } }),
    prisma.channel.findMany({
      where: { active: true },
      include: { country: true, forwarder: true },
    }),
    prisma.receivingCity.findMany({ where: { active: true } }),
    prisma.destinationCity.findMany({ where: { active: true } }),
    prisma.port.findMany({ where: { active: true } }),
    prisma.warehouse.findMany({ where: { active: true } }),
  ]);

  const tempDir = await mkdtemp(path.join(os.tmpdir(), "shipment-recognize-"));
  try {
    const tempPath = path.join(tempDir, `upload${ext}`);
    await writeFile(tempPath, Buffer.from(await file.arrayBuffer()));

    let document: Awaited<ReturnType<typeof extractShipmentDocument>>;
    try {
      document = await extractShipmentDocument(tempPath, file.name);
    } catch (error) {
      if (error instanceof ShipmentFileError) {
        throw new ApiError(422, error.code, error.message);
      }
      throw error;
    }
    if (document.text.trim() === "") {
      throw new ApiError(422, "EMPTY_CONTENT", "文件内容为空，无法识别");
    }

    const result = parseShipmentFileText(document.text, {
      forwarders: forwarders.map((forwarder) => ({
        id: forwarder.id,
        name: forwarder.name,
      })),
      channels: channels.map((channel) => ({
        id: channel.id,
        name: channel.name,
        countryId: channel.countryId,
        countryName: channel.country.nameCn,
        forwarderId: channel.forwarderId,
        forwarderName: channel.forwarder.name,
      })),
      receivingCities: receivingCities.map((city) => ({ id: city.id, name: city.name })),
      destinationCities: destinationCities.map((city) => ({ id: city.id, name: city.name })),
      ports: ports.map((port) => ({
        id: port.id,
        countryId: port.countryId,
        code: port.code,
        nameCn: port.nameCn,
        nameEn: port.nameEn,
      })),
      warehouses: warehouses.map((warehouse) => ({
        id: warehouse.id,
        code: warehouse.code,
        name: warehouse.name,
      })),
    });

    return ok({ ...result, ocrUsed: document.ocrUsed, pageCount: document.pages });
  } finally {
    await rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
  }
});

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
