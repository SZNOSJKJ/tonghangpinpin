import { prisma } from "@core/db";
import { ApiError, handle, ok } from "@core/api";
import { requireUser } from "@core/auth";

/** 解绑微信：必须仍保留其他登录方式（邮箱或手机号），否则会锁死账号 */
export const DELETE = handle(async () => {
  const current = await requireUser();
  const user = await prisma.user.findUnique({
    where: { id: current.id },
    select: { email: true, phone: true, password: true },
  });
  if (!user) throw new ApiError(404, "USER_NOT_FOUND", "账号不存在");
  // 手机号/邮箱均需已设置密码才能用于登录
  const hasPasswordLogin = Boolean(user.password && (user.phone || user.email));
  if (!hasPasswordLogin) {
    throw new ApiError(409, "ACCOUNT_LOCKED", "请先绑定手机号或邮箱并设置密码，再解绑微信");
  }
  await prisma.user.update({ where: { id: current.id }, data: { wechatOpenId: null } });
  return ok({ wechatBound: false });
});

export const runtime = "nodejs";
