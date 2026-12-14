"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { signOut, useSession } from "next-auth/react";
import { Button } from "@/components/ui/button";
import { brand } from "@/config/brand";
import { cn } from "@core/utils";

type NavItem = { href: string; label: string; exact?: boolean };

const sellerNav: NavItem[] = [
  { href: "/market", label: "拼单广场（可选代理）", exact: true },
  { href: "/market/us-same-city", label: "美国同城卡派拼单" },
  { href: "/market/amazon-fast", label: "亚马逊快拼" },
  { href: "/market/express-first-leg", label: "快递派送头程拼单" },
  { href: "/orders", label: "我的拼单" },
  { href: "/shipments", label: "我的货件" },
  { href: "/my-forwarders", label: "我的货代" },
  { href: "/dashboard", label: "数据看板" },
  { href: "/chat", label: "在线客服" },
  { href: "/penalties", label: "处罚申诉" },
  { href: "/invite", label: "邀请有礼" },
  { href: "/help/sensitive", label: "禁运清单" },
];

const adminNav: NavItem[] = [
  { href: "/admin", label: "后台首页" },
  { href: "/admin/users", label: "用户管理" },
  { href: "/admin/payments", label: "支付核销" },
  { href: "/admin/dashboard", label: "数据看板" },
  { href: "/admin/base-data", label: "基础数据" },
  { href: "/admin/price-lists", label: "价格表审核" },
  { href: "/admin/price-audits", label: "价格审核" },
  { href: "/admin/channel-drafts", label: "渠道草案" },
  { href: "/admin/sensitive-goods", label: "敏感货" },
  { href: "/admin/tracking", label: "轨迹对接" },
  { href: "/admin/chat", label: "客服工作台" },
];

const csNav: NavItem[] = [{ href: "/cs", label: "客服工作台" }];

function Brand() {
  return (
    <Link href="/" className="flex shrink-0 items-center gap-2 font-semibold">
      <Image
        src={brand.logoFull}
        alt={brand.name}
        width={1039}
        height={916}
        priority
        className="h-8 w-auto shrink-0 object-contain sm:h-9"
      />
      {brand.name}
    </Link>
  );
}

export function SiteShell({ children }: { children: ReactNode }) {
  const { data: session, status } = useSession();
  const pathname = usePathname();
  const role = session?.user?.role ?? null;
  const nav = role === "ADMIN" ? adminNav : role === "CS" ? csNav : sellerNav;
  const authenticated = status === "authenticated";
  const roleLabel = role === "SELLER" ? "卖家" : role === "ADMIN" ? "管理员" : role === "CS" ? "客服" : "";
  const isActive = (item: NavItem) =>
    item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-40 border-b border-border/70 bg-background/85 shadow-[0_1px_2px_rgba(15,23,42,0.04)] backdrop-blur-md">
        <div className="container flex h-16 items-center gap-3">
          <Brand />

          {authenticated ? (
            <nav className="ml-2 hidden items-center gap-0.5 md:flex">
              {nav.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "whitespace-nowrap rounded-full px-3 py-1.5 text-[13px] transition-colors",
                    isActive(item)
                      ? "bg-primary/10 font-medium text-primary"
                      : "text-muted-foreground hover:bg-muted/70 hover:text-foreground",
                  )}
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          ) : null}

          <div className="ml-auto flex items-center gap-2.5 text-sm">
            {authenticated ? (
              <>
                <div className="hidden items-center gap-2.5 rounded-full border border-border/70 bg-card py-1 pl-1 pr-3 sm:flex">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary/10 text-[11px] font-semibold text-primary">
                    {(session.user.company || session.user.email || "账").slice(0, 1)}
                  </span>
                  <span className="leading-tight">
                    <span className="block text-xs text-foreground">
                      {session.user.email || session.user.company || "我的账号"}
                    </span>
                    <span className="block text-[11px] text-muted-foreground">
                      {roleLabel}
                      {role === "SELLER" && !session.user.verified ? " · 未认证" : ""}
                    </span>
                  </span>
                </div>
                <Button variant="ghost" size="sm" asChild>
                  <Link href="/account">账号安全</Link>
                </Button>
                <Button variant="outline" size="sm" onClick={() => signOut({ callbackUrl: "/login" })}>
                  退出
                </Button>
              </>
            ) : (
              <>
                <Button variant="ghost" size="sm" asChild>
                  <Link href="/login">登录</Link>
                </Button>
                <Button size="sm" asChild>
                  <Link href="/register">注册</Link>
                </Button>
              </>
            )}
          </div>
        </div>

        {authenticated ? (
          <nav className="flex gap-1 overflow-x-auto border-t px-4 py-2 md:hidden">
            {nav.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "whitespace-nowrap rounded-lg px-2.5 py-1 text-xs transition-colors",
                  isActive(item)
                    ? "bg-primary/10 font-medium text-primary"
                    : "text-muted-foreground hover:bg-muted/70",
                )}
              >
                {item.label}
              </Link>
            ))}
          </nav>
        ) : null}
      </header>
      <main className="min-h-[calc(100vh-3.5rem)]">{children}</main>
    </div>
  );
}
