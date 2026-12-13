import type { NextAuthOptions, Session } from "next-auth";
import { getServerSession } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import type { Role } from "@prisma/client";
import { prisma } from "./db";
import { ApiError } from "./api";

export interface SessionUser {
  id: string;
  email: string;
  role: Role;
  verified: boolean;
  disabled: boolean;
  company: string | null;
}

/** 登录有效期（秒）：12 小时，Cookie 与 JWT 共用 */
const SESSION_MAX_AGE = 60 * 60 * 12;

/** 与 NextAuth 内部规则保持一致：NEXTAUTH_URL 为 https 时才使用 Secure 前缀 Cookie */
const useSecureCookies = (process.env.NEXTAUTH_URL ?? "").startsWith("https://");

/**
 * Cookie 按域名隔离、不区分端口，默认的 next-auth.* 名称会与 localhost 上
 * 其他 NextAuth 应用互相覆盖（密钥不同 → 解密失败 → 被动登出），故改用专属前缀。
 */
const cookieName = (suffix: string) =>
  `${useSecureCookies ? "__Secure-" : ""}pinyunbao.${suffix}`;

export const authOptions: NextAuthOptions = {
  session: { strategy: "jwt", maxAge: SESSION_MAX_AGE },
  // NextAuth 默认的 sessionToken Cookie 不带过期时间，属浏览器会话 Cookie，
  // 关闭浏览器即丢失导致被动退出登录；这里显式设置 maxAge 使其持久化。
  cookies: {
    sessionToken: {
      name: cookieName("session-token"),
      options: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: useSecureCookies,
        maxAge: SESSION_MAX_AGE,
      },
    },
    csrfToken: {
      name: cookieName("csrf-token"),
      options: { httpOnly: true, sameSite: "lax", path: "/", secure: useSecureCookies },
    },
  },
  pages: { signIn: "/login" },
  providers: [
    CredentialsProvider({
      name: "邮箱密码",
      credentials: {
        email: { label: "邮箱", type: "email" },
        password: { label: "密码", type: "password" },
        agreed: { label: "同意协议", type: "text" },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials.password) return null;
        // 登录前必须勾选同意用户服务协议与隐私政策
        if (credentials.agreed !== "true") return null;
        const user = await prisma.user.findUnique({ where: { email: credentials.email.toLowerCase() } });
        if (!user) return null;
        if (user.disabled) return null;
        const matched = await bcrypt.compare(credentials.password, user.password);
        if (!matched) return null;
        return {
          id: user.id,
          email: user.email,
          name: user.company ?? user.email,
          role: user.role,
          verified: user.verified,
          disabled: user.disabled,
          company: user.company,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.uid = (user as { id: string }).id;
        token.role = (user as { role: Role }).role;
        token.verified = (user as { verified: boolean }).verified;
        token.disabled = (user as { disabled: boolean }).disabled;
        token.company = (user as { company: string | null }).company ?? null;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = String(token.uid ?? "");
        session.user.role = (token.role as Role) ?? "SELLER";
        session.user.verified = Boolean(token.verified);
        session.user.disabled = Boolean(token.disabled);
        session.user.company = (token.company as string | null) ?? null;
      }
      return session;
    },
  },
};

export async function getSessionUser(): Promise<SessionUser | null> {
  const session = (await getServerSession(authOptions)) as Session | null;
  if (!session?.user?.id) return null;
  return {
    id: session.user.id,
    email: session.user.email ?? "",
    role: session.user.role,
    verified: session.user.verified,
    disabled: session.user.disabled,
    company: session.user.company,
  };
}

export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) throw new ApiError(401, "UNAUTHENTICATED", "请先登录");
  return user;
}

export async function requireRole(
  roles: Role[],
  opts?: { allowUnverified?: boolean },
): Promise<SessionUser> {
  const user = await requireUser();
  if (!roles.includes(user.role)) {
    throw new ApiError(403, "FORBIDDEN", "没有访问权限");
  }
  if (user.role === "SELLER" && !user.verified && !opts?.allowUnverified) {
    throw new ApiError(403, "SELLER_NOT_VERIFIED", "请先完成企业实名认证");
  }
  return user;
}

export function isAdmin(user: SessionUser | null): boolean {
  return user?.role === "ADMIN";
}
