"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getProviders, signIn } from "next-auth/react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Alert } from "@/components/ui/misc";
import { brand } from "@/config/brand";

export default function LoginPage() {
  const router = useRouter();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [wechatEnabled, setWechatEnabled] = useState(false);

  // 仅当服务端配置了微信凭证（Provider 已注册）时才展示微信入口
  useEffect(() => {
    getProviders()
      .then((providers) => setWechatEnabled(Boolean(providers?.wechat)))
      .catch(() => undefined);
  }, []);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!agreed) {
      setError("请先阅读并勾选同意《用户服务协议》和《隐私政策》");
      return;
    }
    setError(null);
    setLoading(true);
    const result = await signIn("credentials", {
      identifier,
      password,
      agreed: "true",
      redirect: false,
    });
    setLoading(false);
    if (!result || result.error) {
      setError("邮箱 / 手机号或密码不正确");
      return;
    }
    router.push("/");
    router.refresh();
  }

  return (
    <div className="container flex min-h-[calc(100vh-3.5rem)] items-center justify-center py-12">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="text-xl">登录</CardTitle>
          <CardDescription>使用邮箱或手机号登录{brand.name}</CardDescription>
        </CardHeader>
        <CardContent>
          <form className="space-y-4" onSubmit={onSubmit}>
            {error ? <Alert tone="danger">{error}</Alert> : null}
            <Field label="邮箱 / 手机号">
              <Input
                type="text"
                required
                autoComplete="username"
                value={identifier}
                onChange={(event) => setIdentifier(event.target.value)}
                placeholder="you@company.com 或 13800138000"
              />
            </Field>
            <Field label="密码">
              <Input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="至少 8 位，含字母和数字"
              />
            </Field>
            <label className="flex items-start gap-2 rounded-lg border bg-muted/40 p-3 text-sm">
              <input
                type="checkbox"
                className="mt-0.5"
                checked={agreed}
                onChange={(event) => setAgreed(event.target.checked)}
              />
              <span className="text-muted-foreground">
                我已阅读并同意
                <Link href="/terms" target="_blank" className="mx-1 text-primary hover:underline">
                  《用户服务协议》
                </Link>
                和
                <Link href="/privacy" target="_blank" className="mx-1 text-primary hover:underline">
                  《隐私政策》
                </Link>
              </span>
            </label>
            <Button className="w-full" type="submit" disabled={loading || !agreed}>
              {loading ? "登录中…" : "登录"}
            </Button>
          </form>

          {wechatEnabled ? (
            <>
              <div className="my-4 flex items-center gap-3 text-xs text-muted-foreground">
                <span className="h-px flex-1 bg-border" />
                或
                <span className="h-px flex-1 bg-border" />
              </div>
              <Button
                type="button"
                variant="outline"
                className="w-full"
                disabled={!agreed}
                onClick={() => signIn("wechat", { callbackUrl: "/" })}
              >
                微信扫码登录
              </Button>
              {!agreed ? (
                <p className="mt-2 text-xs text-muted-foreground">请先勾选同意协议后再使用微信登录</p>
              ) : null}
            </>
          ) : null}

          <div className="mt-5 space-y-2 text-sm text-muted-foreground">
            <p>
              还没有账号？
              <Link href="/register" className="ml-1 text-primary hover:underline">
                注册卖家
              </Link>
            </p>
            {process.env.NODE_ENV !== "production" ? (
              <div className="rounded-lg bg-muted/60 p-3 text-xs leading-relaxed">
                <p>本地演示账号（密码均为 Passw0rd!）：</p>
                <p>卖家 seller1@pinyunbao.com ｜ 管理员 admin@pinyunbao.com</p>
              </div>
            ) : null}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
