import { prisma } from "@core/db";
import { handle, ok } from "@core/api";
import { requireUser } from "@core/auth";

/** 账号安全信息：登录标识与可用登录方式（不返回任何凭证内容） */
export const GET = handle(async () => {
  const current = await requireUser();
  const user = await prisma.user.findUnique({
    where: { id: current.id },
    select: { email: true, phone: true, wechatOpenId: true, password: true },
  });
  return ok({
    email: user?.email ?? null,
    phone: user?.phone ?? null,
    wechatBound: Boolean(user?.wechatOpenId),
    hasPassword: Boolean(user?.password),
  });
});

export const runtime = "nodejs";
