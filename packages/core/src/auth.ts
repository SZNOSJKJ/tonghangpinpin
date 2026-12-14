import type { NextAuthOptions, Session } from "next-auth";
import { getServerSession } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import type { OAuthConfig } from "next-auth/providers/oauth";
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

/** 中国大陆手机号：11 位、1 开头，去掉空格/横线/国家码后校验 */
export function normalizePhone(input?: string | null): string | null {
  if (!input) return null;
  const digits = input.replace(/\D/g, "");
  const local = digits.length === 13 && digits.startsWith("86") ? digits.slice(2) : digits;
  return /^1[3-9]\d{9}$/.test(local) ? local : null;
}

/** 微信登录所需凭证；未配置时不注册该 Provider，前端也不会展示入口 */
const wechatAppId = process.env.WECHAT_APP_ID;
const wechatAppSecret = process.env.WECHAT_APP_SECRET;

interface WechatProfile {
  openid: string;
  unionid?: string;
  nickname?: string;
  headimgurl?: string;
}

/**
 * next-auth v4 未内置微信 Provider，且微信的授权/取 token 接口参数名（appid/secret）
 * 与 OAuth 标准（client_id/client_secret）不同，故自定义实现：
 * 授权走网站应用扫码（snsapi_login），换取 token 与用户信息时手动拼参数。
 */
function wechatProviderConfig(appId: string, appSecret: string): OAuthConfig<WechatProfile> {
  return {
    id: "wechat",
    name: "微信",
    type: "oauth",
    clientId: appId,
    clientSecret: appSecret,
    // 微信不支持 PKCE，仅校验 state
    checks: ["state"],
    authorization: {
      url: "https://open.weixin.qq.com/connect/qrconnect",
      params: { scope: "snsapi_login", appid: appId },
    },
    token: {
      url: "https://api.weixin.qq.com/sns/oauth2/access_token",
      async request({ params, provider }) {
        const url = new URL("https://api.weixin.qq.com/sns/oauth2/access_token");
        url.searchParams.set("appid", provider.clientId as string);
        url.searchParams.set("secret", provider.clientSecret as string);
        url.searchParams.set("code", String(params.code));
        url.searchParams.set("grant_type", "authorization_code");
        const response = await fetch(url);
        return { tokens: await response.json() };
      },
    },
    userinfo: {
      url: "https://api.weixin.qq.com/sns/userinfo",
      async request({ tokens }) {
        const t = tokens as { access_token?: string; openid?: string };
        const url = new URL("https://api.weixin.qq.com/sns/userinfo");
        url.searchParams.set("access_token", String(t.access_token));
        url.searchParams.set("openid", String(t.openid));
        url.searchParams.set("lang", "zh_CN");
        const response = await fetch(url);
        return response.json();
      },
    },
    profile(profile) {
      return {
        id: profile.unionid ?? profile.openid,
        name: profile.nickname ?? "微信用户",
        email: null,
        image: profile.headimgurl,
        // 占位值，真实账号信息在 signIn 回调里按 openid 覆盖
        role: "SELLER" as Role,
        verified: false,
        disabled: false,
        company: null,
      };
    },
  };
}

const providers: NextAuthOptions["providers"] = [
  CredentialsProvider({
    name: "账号密码",
    credentials: {
      // 支持邮箱或手机号
      identifier: { label: "邮箱或手机号", type: "text" },
      password: { label: "密码", type: "password" },
      agreed: { label: "同意协议", type: "text" },
    },
    async authorize(credentials) {
      const identifier = (credentials?.identifier ?? "").trim();
      const password = credentials?.password ?? "";
      if (!identifier || !password) return null;
      // 登录前必须勾选同意用户服务协议与隐私政策
      if (credentials?.agreed !== "true") return null;

      const isEmail = identifier.includes("@");
      const phone = isEmail ? null : normalizePhone(identifier);
      if (!isEmail && !phone) return null;

      let user = isEmail
        ? await prisma.user.findUnique({ where: { email: identifier.toLowerCase() } })
        : await prisma.user.findUnique({ where: { phone: phone as string } });

      // 手机号首次登录自动建号（邮箱注册仍走 /register 流程）
      if (!user && phone) {
        const hashed = await bcrypt.hash(password, 10);
        user = await prisma.user.create({
          data: { phone, password: hashed, role: "SELLER", verifyStatus: "PENDING" },
        });
      }
      if (!user) return null;
      if (user.disabled) return null;
      if (!user.password) return null;

      const matched = await bcrypt.compare(password, user.password);
      if (!matched) return null;
      return {
        id: user.id,
        email: user.email ?? "",
        name: user.company ?? user.email ?? user.phone ?? "用户",
        role: user.role,
        verified: user.verified,
        disabled: user.disabled,
        company: user.company,
      };
    },
  }),
];

if (wechatAppId && wechatAppSecret) {
  providers.push(wechatProviderConfig(wechatAppId, wechatAppSecret));
}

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
  providers,
  callbacks: {
    /** 微信扫码：按 openid 自动建号/登录，并把库内账号信息带入后续 jwt 回调 */
    async signIn({ user, account, profile }) {
      if (account?.provider !== "wechat") return true;
      const openId =
        account.providerAccountId || (profile as { openid?: string } | undefined)?.openid;
      if (!openId) return false;

      let dbUser = await prisma.user.findUnique({ where: { wechatOpenId: openId } });
      if (!dbUser) {
        dbUser = await prisma.user.create({
          data: { wechatOpenId: openId, role: "SELLER", verifyStatus: "PENDING" },
        });
      }
      if (dbUser.disabled) return false;

      user.id = dbUser.id;
      user.email = dbUser.email;
      user.name = dbUser.company ?? dbUser.email ?? "微信用户";
      Object.assign(user, {
        role: dbUser.role,
        verified: dbUser.verified,
        disabled: dbUser.disabled,
        company: dbUser.company,
      });
      return true;
    },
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
