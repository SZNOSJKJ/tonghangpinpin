import { prisma } from "@core/db";
import { handle, ApiError } from "@core/api";
import { requireRole } from "@core/auth";
import { readUploadedFile } from "@core/storage";

/** 营业执照查看：仅管理员，文件不在 public 目录下 */
export const GET = handle(async (_req, { params }: { params: { id: string } }) => {
  await requireRole(["ADMIN"]);

  const user = await prisma.user.findUnique({
    where: { id: params.id },
    select: { businessLicenseUrl: true },
  });
  if (!user) throw new ApiError(404, "USER_NOT_FOUND", "用户不存在");

  const file = await readUploadedFile(user.businessLicenseUrl, "licenses");
  if (!file) throw new ApiError(404, "LICENSE_NOT_FOUND", "营业执照文件不存在");

  return new Response(new Uint8Array(file.bytes), {
    headers: {
      "Content-Type": file.contentType,
      "Content-Disposition": `inline; filename="${file.fileName}"`,
      "Cache-Control": "private, no-store",
    },
  });
});

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
