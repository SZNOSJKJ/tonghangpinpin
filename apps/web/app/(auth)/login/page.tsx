"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getProviders, signIn } from "next-auth/react";
import { Button } from "@/components/ui/button";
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
    <div className="container flex min-h-[calc(100vh-4.5rem)] items-center justify-center py-14">
      <div className="grid w-full max-w-5xl overflow-hidden rounded-2xl border border-border/70 bg-card shadow-pop lg:grid-cols-[0.9fr_1fr]">
        <aside className="gradient-brand relative hidden flex-col justify-between p-11 lg:flex">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 opacity-40 [background-image:radial-gradient(420px_240px_at_85%_15%,rgba(255,255,255,0.26),transparent_70%)]"
          />
          <div className="relative">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-white/60">跨境物流 · 同渠道拼单</p>
            <h2 className="mt-6 text-[32px] font-semibold leading-[1.18] tracking-[-0.03em] text-white">
              同一个渠道，
              <br />
              拼一票更省
            </h2>
            <p className="mt-5 max-w-xs text-sm leading-relaxed text-white/65">
              发布货件、匹配同线路卖家、双方确认即成单，合并计费重直接降低你的运费。
            </p>
          </div>
          <ul className="relative mt-10 space-y-3.5 text-sm text-white/80">
            {["同渠道同目的国同起运城市拼单", "节约金额实时可见，双方确认即成单", "拼单成立自动投保，全程轨迹可查"].map(
              (item) => (
                <li key={item} className="flex items-start gap-3">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-white/70" />
                  {item}
                </li>
              ),
            )}
          </ul>
          <p className="relative mt-10 text-xs text-white/40">平台服务费固定为节约额的 30%，其余 70% 双方平分</p>
        </aside>

        <div className="p-8 sm:p-12">
          <div className="mx-auto w-full max-w-sm">
            <h1 className="page-title">登录</h1>
            <p className="page-subtitle">使用邮箱或手机号登录{brand.name}</p>
            <form className="mt-8 space-y-5" onSubmit={onSubmit}>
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
              <label className="flex items-start gap-2.5 rounded-lg border border-border/70 bg-muted/40 p-3.5 text-sm">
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
              <Button className="w-full" size="lg" type="submit" disabled={loading || !agreed}>
                {loading ? "登录中…" : "登录"}
              </Button>
            </form>

            {wechatEnabled ? (
              <>
                <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground">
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

            <div className="mt-7 space-y-2 text-sm text-muted-foreground">
              <p>
                还没有账号？
                <Link href="/register" className="ml-1 font-medium text-primary hover:underline">
                  注册卖家
                </Link>
              </p>
              {process.env.NODE_ENV !== "production" ? (
                <div className="rounded-lg border border-border/70 bg-muted/40 p-3 text-xs leading-relaxed">
                  <p>本地演示账号（密码均为 Passw0rd!）：</p>
                  <p>卖家 seller1@pinyunbao.com ｜ 管理员 admin@pinyunbao.com</p>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
