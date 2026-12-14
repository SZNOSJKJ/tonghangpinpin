import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@core/db";
import { ApiError, handle, ok, parseJson } from "@core/api";
import { requireUser } from "@core/auth";

const schema = z.object({
  currentPassword: z.string().optional(),
  newPassword: z
    .string()
    .min(8, "密码至少 8 位")
    .max(64)
    .regex(/[A-Za-z]/, "密码需包含字母")
    .regex(/\d/, "密码需包含数字"),
});

/** 设置或修改登录密码；已设置过密码时需校验原密码 */
export const POST = handle(async (req) => {
  const current = await requireUser();
  const body = schema.parse(await parseJson(req));
  const user = await prisma.user.findUnique({
    where: { id: current.id },
    select: { password: true },
  });
  if (!user) throw new ApiError(404, "USER_NOT_FOUND", "账号不存在");

  if (user.password) {
    if (!body.currentPassword) {
      throw new ApiError(400, "CURRENT_PASSWORD_REQUIRED", "请输入当前密码");
    }
    const matched = await bcrypt.compare(body.currentPassword, user.password);
    if (!matched) throw new ApiError(400, "CURRENT_PASSWORD_INVALID", "当前密码不正确");
  }

  await prisma.user.update({
    where: { id: current.id },
    data: { password: await bcrypt.hash(body.newPassword, 10) },
  });
  return ok({ updated: true });
});

export const runtime = "nodejs";
