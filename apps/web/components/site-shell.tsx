"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { signOut, useSession } from "next-auth/react";
import { Button } from "@/components/ui/button";
import { brand } from "@/config/brand";
import { cn } from "@core/utils";

type NavItem = { href?: string; label: string; exact?: boolean; children?: NavItem[] };

const sellerNav: NavItem[] = [
  { href: "/market", label: "拼单广场（可选代理）", exact: true },
  { href: "/market/us-same-city", label: "美国同城卡派拼单（超大件、大货）" },
  { href: "/market/amazon-fast", label: "亚马逊快拼" },
  { href: "/market/express-first-leg", label: "快递派送头程拼单" },
  {
    label: "个人中心",
    children: [
      { href: "/orders", label: "我的拼单" },
      { href: "/shipments", label: "我的货件" },
      { href: "/my-forwarders", label: "我的货代", exact: true },
      { href: "/my-forwarders/batch", label: "批量上传货代渠道", exact: true },
      { href: "/dashboard", label: "数据看板" },
      { href: "/penalties", label: "处罚申诉" },
    ],
  },
  { href: "/chat", label: "在线客服" },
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
  { href: "/admin/sensitive-goods", label: "敏感货" },
  { href: "/admin/tracking", label: "轨迹对接" },
  { href: "/admin/chat", label: "客服工作台" },
];

const csNav: NavItem[] = [{ href: "/cs", label: "客服工作台" }];

function Brand() {
  return (
    <Link href="/" className="flex shrink-0 items-center gap-3">
      <Image
        src={brand.logoFull}
        alt={brand.name}
        width={707}
        height={736}
        priority
        className="h-10 w-auto shrink-0 object-contain sm:h-11"
      />
      {/* 品牌名 + 域名：两行撑满 LOGO 高度，首末行贴齐 LOGO 上下边缘，且两行宽度拉齐 */}
      <span className="flex flex-col justify-between self-stretch">
        <span className="block w-full [text-align-last:justify] text-[22px] font-semibold leading-[1.05] tracking-[-0.02em] text-foreground sm:text-[26px]">
          {brand.name}
        </span>
        <span className="block w-full [text-align-last:justify] text-[12px] font-medium leading-[1.1] tracking-[0.06em] text-muted-foreground sm:text-[13px]">
          {brand.domain}
        </span>
      </span>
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
    item.href
      ? item.exact
        ? pathname === item.href
        : pathname === item.href || pathname.startsWith(`${item.href}/`)
      : false;
  const isGroupActive = (item: NavItem) => Boolean(item.children?.some((child) => isActive(child)));
  const navGroups = nav.filter((item) => item.children);
  const navLinks = nav.filter((item) => !item.children);
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const groupRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setOpenGroup(null);
  }, [pathname]);

  useEffect(() => {
    if (!openGroup) return;
    const onPointerDown = (event: MouseEvent) => {
      if (groupRef.current && !groupRef.current.contains(event.target as Node)) setOpenGroup(null);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenGroup(null);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [openGroup]);

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-40 bg-card/90 backdrop-blur-xl">
        <div className="container flex h-[72px] items-center gap-4">
          <Brand />

          <div className="ml-auto flex items-center gap-2.5 text-sm">
            {authenticated ? (
              <>
                <div className="hidden items-center gap-2.5 rounded-full border border-border/70 bg-background/60 py-1 pl-1 pr-3.5 sm:flex">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-[12px] font-semibold text-primary-foreground">
                    {(session.user.company || session.user.email || "账").slice(0, 1)}
                  </span>
                  <span className="leading-tight">
                    <span className="block text-[13px] text-foreground">
                      {session.user.email || session.user.company || "我的账号"}
                    </span>
                    <span className="block text-[11px] text-muted-foreground">
                      {roleLabel}
                      {role === "SELLER" && !session.user.verified ? " · 未认证" : ""}
                    </span>
                  </span>
                </div>
                <Button variant="ghost" size="sm" className="h-9 px-3 text-[13px]" asChild>
                  <Link href="/account">账号安全</Link>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-9 px-3.5 text-[13px]"
                  onClick={() => signOut({ callbackUrl: "/login" })}
                >
                  退出
                </Button>
              </>
            ) : (
              <>
                <Button variant="ghost" size="sm" className="h-9 px-3" asChild>
                  <Link href="/login">登录</Link>
                </Button>
                <Button size="sm" className="h-9 px-4" asChild>
                  <Link href="/register">注册</Link>
                </Button>
              </>
            )}
          </div>
        </div>

        {authenticated ? (
          <nav className="border-t border-border/60 bg-card">
            <div className="container flex items-center gap-0.5 py-2.5">
              <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
                {navLinks.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href ?? "/"}
                    className={cn(
                      "whitespace-nowrap rounded-full px-3.5 py-1.5 text-[13.5px] tracking-tight transition-colors",
                      isActive(item)
                        ? "bg-primary font-medium text-primary-foreground shadow-[0_1px_2px_rgba(74,44,20,0.18)]"
                        : "text-muted-foreground hover:bg-muted/70 hover:text-foreground",
                    )}
                  >
                    {item.label}
                  </Link>
                ))}
              </div>

              {navGroups.map((item) => (
                <div key={item.label} ref={groupRef} className="relative ml-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setOpenGroup(openGroup === item.label ? null : item.label)}
                    className={cn(
                      "flex items-center gap-1 whitespace-nowrap rounded-full px-3.5 py-1.5 text-[13.5px] tracking-tight transition-colors",
                      isGroupActive(item) || openGroup === item.label
                        ? "bg-primary font-medium text-primary-foreground shadow-[0_1px_2px_rgba(74,44,20,0.18)]"
                        : "text-muted-foreground hover:bg-muted/70 hover:text-foreground",
                    )}
                  >
                    {item.label}
                    <span
                      className={cn("text-[10px] transition-transform", openGroup === item.label ? "rotate-180" : "")}
                      aria-hidden
                    >
                      ▾
                    </span>
                  </button>

                  {openGroup === item.label && item.children ? (
                    <div className="absolute right-0 top-full z-50 mt-2.5 w-56 rounded-xl border border-border/70 bg-card p-1.5 shadow-pop">
                      {item.children.map((child) => (
                        <Link
                          key={child.href}
                          href={child.href ?? "/"}
                          onClick={() => setOpenGroup(null)}
                          className={cn(
                            "block rounded-lg px-3 py-2 text-[13.5px] transition-colors",
                            isActive(child)
                              ? "bg-primary/10 font-medium text-primary"
                              : "text-muted-foreground hover:bg-muted/70 hover:text-foreground",
                          )}
                        >
                          {child.label}
                        </Link>
                      ))}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          </nav>
        ) : null}

        <div className="h-[2px] w-full bg-gradient-to-r from-primary/70 via-primary/20 to-transparent" />
      </header>
      <main className="min-h-[calc(100vh-7rem)]">{children}</main>
    </div>
  );
}
