import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { getSessionUser } from "@core/auth";

/** 账号安全页：任意已登录角色可访问 */
export default async function AccountLayout({ children }: { children: ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return <>{children}</>;
}
