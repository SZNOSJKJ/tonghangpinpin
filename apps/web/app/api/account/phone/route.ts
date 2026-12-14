import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@core/db";
import { ApiError, handle, ok, parseJson } from "@core/api";
import { normalizePhone, requireUser } from "@core/auth";

const bindSchema = z.object({
  phone: z.string().trim().min(1, "请输入手机号"),
  password: z.string().optional(),
});

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: string }).code === "P2002";
}

/** 绑定手机号（登录手机号变更需要密码确认，避免会话被盗后直接换绑） */
export const POST = handle(async (req) => {
  const current = await requireUser();
  const body = bindSchema.parse(await parseJson(req));
  const phone = normalizePhone(body.phone);
  if (!phone) throw new ApiError(400, "INVALID_PHONE", "手机号格式不正确");

  const user = await prisma.user.findUnique({
    where: { id: current.id },
    select: { password: true, phone: true },
  });
  if (!user) throw new ApiError(404, "USER_NOT_FOUND", "账号不存在");

  if (user.password) {
    if (!body.password) throw new ApiError(400, "PASSWORD_REQUIRED", "请输入登录密码以确认");
    const matched = await bcrypt.compare(body.password, user.password);
    if (!matched) throw new ApiError(400, "PASSWORD_INVALID", "密码不正确");
  }

  try {
    await prisma.user.update({ where: { id: current.id }, data: { phone } });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ApiError(409, "PHONE_TAKEN", "该手机号已被其他账号绑定");
    }
    throw error;
  }
  return ok({ phone });
});

/** 解绑手机号：必须仍保留其他登录方式（邮箱或微信），否则会锁死账号 */
export const DELETE = handle(async () => {
  const current = await requireUser();
  const user = await prisma.user.findUnique({
    where: { id: current.id },
    select: { email: true, wechatOpenId: true, password: true },
  });
  if (!user) throw new ApiError(404, "USER_NOT_FOUND", "账号不存在");
  // 邮箱/微信本身是登录标识，但没有密码仍无法用密码登录
  const hasEmailLogin = Boolean(user.email && user.password);
  if (!hasEmailLogin && !user.wechatOpenId) {
    throw new ApiError(409, "ACCOUNT_LOCKED", "请先绑定邮箱并设置密码，或绑定微信，再解绑手机号");
  }
  await prisma.user.update({ where: { id: current.id }, data: { phone: null } });
  return ok({ phone: null });
});

export const runtime = "nodejs";
