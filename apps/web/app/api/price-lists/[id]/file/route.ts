import { prisma } from "@core/db";
import { handle, ApiError } from "@core/api";
import { requireRole } from "@core/auth";
import { readUploadedFile } from "@core/storage";

/** 价格表原件下载：上传人本人或管理员，文件不在 public 目录下 */
export const GET = handle(async (_req, { params }: { params: { id: string } }) => {
  const user = await requireRole(["SELLER", "ADMIN"]);

  const priceList = await prisma.priceList.findUnique({
    where: { id: params.id },
    select: { uploadedBy: true, filePath: true },
  });
  if (!priceList) throw new ApiError(404, "PRICE_LIST_NOT_FOUND", "价格表不存在");
  if (user.role !== "ADMIN" && priceList.uploadedBy !== user.id) {
    throw new ApiError(403, "FORBIDDEN", "无权查看该价格表");
  }

  const file = await readUploadedFile(priceList.filePath, "pricelists");
  if (!file) throw new ApiError(404, "PRICE_LIST_FILE_NOT_FOUND", "价格表文件不存在");

  return new Response(new Uint8Array(file.bytes), {
    headers: {
      "Content-Type": file.contentType,
      "Content-Disposition": `attachment; filename="${file.fileName}"`,
      "Cache-Control": "private, no-store",
    },
  });
});

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
