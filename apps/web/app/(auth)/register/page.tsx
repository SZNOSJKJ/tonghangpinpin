"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import { apiFetch, errorMessage } from "@core/client";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Alert, Select } from "@/components/ui/misc";

type CompanyType = "SELLER" | "FORWARDER";

export default function RegisterPage() {
  const router = useRouter();
  const [companyType, setCompanyType] = useState<CompanyType>("SELLER");
  const [company, setCompany] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [license, setLicense] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const isForwarder = companyType === "FORWARDER";

  // 邀请链接形如 /register?ref=ABCD1234，自动带入并允许手动修改
  useEffect(() => {
    const ref = new URLSearchParams(window.location.search).get("ref");
    if (ref) setInviteCode(ref.trim().toUpperCase());
  }, []);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (isForwarder) {
      setError("货代/物流公司不能注册为平台卖家，请联系平台商务合作");
      return;
    }
    if (!license) {
      setError("请上传企业营业执照");
      return;
    }
    setLoading(true);
    try {
      const form = new FormData();
      form.append("companyType", companyType);
      form.append("company", company);
      form.append("email", email);
      form.append("password", password);
      if (inviteCode.trim()) form.append("inviteCode", inviteCode.trim());
      form.append("license", license);

      await apiFetch("/api/register", { method: "POST", body: form });
      // NextAuth 授权要求携带协议同意标记，缺失会被拒绝；与登录页保持一致
      const result = await signIn("credentials", { email, password, agreed: "true", redirect: false });
      if (!result || result.error) {
        router.push("/login");
        return;
      }
      router.push("/");
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="container flex min-h-[calc(100vh-4.5rem)] items-center justify-center py-14">
      <div className="w-full max-w-xl overflow-hidden rounded-2xl border border-border/70 bg-card shadow-pop">
        <div className="gradient-brand px-8 py-8">
          <h1 className="text-xl font-semibold tracking-[-0.02em] text-white">注册卖家账号</h1>
          <p className="mt-2 text-sm leading-relaxed text-white/70">
            仅限贸易/电商卖家注册，注册时须提交营业执照，平台审核通过后方可发布货件与拼单
          </p>
        </div>

        <div className="p-8">
          <form className="space-y-5" onSubmit={onSubmit}>
            {error ? <Alert tone="danger">{error}</Alert> : null}
            <Field label="企业类型" hint="货代/物流公司不开放注册">
              <Select
                required
                value={companyType}
                onChange={(event) => setCompanyType(event.target.value as CompanyType)}
              >
                <option value="SELLER">贸易 / 电商卖家</option>
                <option value="FORWARDER">货代 / 物流公司</option>
              </Select>
            </Field>
            {isForwarder ? (
              <Alert tone="warning">
                货代/物流公司不能注册为平台卖家。如为货代企业，请联系平台商务合作，无需在此注册。
              </Alert>
            ) : null}
            <Field label="企业名称">
              <Input
                required
                minLength={2}
                value={company}
                onChange={(event) => setCompany(event.target.value)}
                placeholder="深圳市某某贸易有限公司"
              />
            </Field>
            <Field label="营业执照" hint="JPG / PNG / WEBP / PDF，不超过 10MB，用于企业实名审核">
              <input
                type="file"
                required
                accept=".jpg,.jpeg,.png,.webp,.pdf"
                className="block w-full rounded-lg border border-input bg-card px-3 py-2.5 text-sm"
                onChange={(event) => setLicense(event.target.files?.[0] ?? null)}
              />
              {license ? <p className="hint mt-1">已选择：{license.name}</p> : null}
            </Field>
            <Field label="邮箱">
              <Input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </Field>
            <Field label="密码" hint="至少 8 位，必须同时包含字母和数字">
              <Input
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </Field>
            <Field label="邀请码" hint="选填，填写后邀请人可获得抵用券奖励">
              <Input
                value={inviteCode}
                onChange={(event) => setInviteCode(event.target.value.toUpperCase())}
                placeholder="例如 ABCD2345"
                autoComplete="off"
              />
            </Field>
            <Button className="w-full" size="lg" type="submit" disabled={loading || isForwarder}>
              {loading ? "提交中…" : isForwarder ? "货代公司不可注册" : "注册并提交审核"}
            </Button>
          </form>
          <p className="mt-6 text-sm text-muted-foreground">
            已有账号？
            <Link href="/login" className="ml-1 font-medium text-primary hover:underline">
              直接登录
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
