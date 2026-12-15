"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getProviders, signIn } from "next-auth/react";
import { Button } from "@/components/ui/button";
import { Alert, Spinner } from "@/components/ui/misc";
import { brand } from "@/config/brand";

/**
 * 微信扫码中转页：登录页点击「微信扫码登录」时在弹窗中打开，
 * 这里先确认服务端已注册微信 Provider，再跳到微信开放平台的扫码授权页，
 * 扫码完成后回跳 /login/wechat/done。
 */
export default function WechatLoginPage() {
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let cancelled = false;
    getProviders()
      .then((providers) => {
        if (cancelled) return;
        if (!providers?.wechat) {
          setError("微信登录尚未配置：需在微信开放平台申请「网站应用」，并把 AppID / AppSecret 写入服务端环境变量");
          setChecking(false);
          return;
        }
        void signIn("wechat", { callbackUrl: "/login/wechat/done" });
      })
      .catch(() => {
        if (cancelled) return;
        setError("微信登录暂时不可用，请返回使用邮箱或手机号登录");
        setChecking(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="container flex min-h-[70vh] items-center justify-center py-10">
      <div className="w-full max-w-sm rounded-2xl border border-border/70 bg-card p-8 text-center shadow-pop">
        <h1 className="text-lg font-semibold tracking-tight">微信扫码登录</h1>
        {error ? (
          <div className="mt-4 space-y-3 text-left">
            <Alert tone="danger">{error}</Alert>
            <div className="flex gap-2">
              <Button variant="outline" className="flex-1" onClick={() => window.close()}>
                关闭窗口
              </Button>
              <Button className="flex-1" asChild>
                <Link href="/login">返回登录</Link>
              </Button>
            </div>
          </div>
        ) : (
          <>
            <p className="hint mt-1">{checking ? "正在准备扫码窗口…" : "正在跳转到微信授权页…"}</p>
            <div className="mt-6 flex items-center justify-center gap-2 text-sm text-muted-foreground">
              <Spinner /> 加载中…
            </div>
            <p className="hint mt-6">请使用微信扫描二维码并确认登录{brand.name}，完成后本窗口会自动关闭</p>
          </>
        )}
      </div>
    </div>
  );
}
