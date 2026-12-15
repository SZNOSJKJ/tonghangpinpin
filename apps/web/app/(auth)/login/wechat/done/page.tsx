"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { brand } from "@/config/brand";

/** 微信授权回调落点：登录态已写入 Cookie，提示用户返回原页面 */
export default function WechatLoginDonePage() {
  useEffect(() => {
    const timer = setTimeout(() => window.close(), 2500);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="container flex min-h-[70vh] items-center justify-center py-10">
      <div className="w-full max-w-sm rounded-2xl border border-border/70 bg-card p-8 text-center shadow-pop">
        <h1 className="text-lg font-semibold tracking-tight text-emerald-600">登录成功</h1>
        <p className="hint mt-2">已登录{brand.name}，本窗口即将自动关闭</p>
        <Button className="mt-6 w-full" onClick={() => window.close()}>
          关闭窗口
        </Button>
        <p className="hint mt-4">若窗口未关闭，请手动关闭并回到原页面继续操作</p>
      </div>
    </div>
  );
}
