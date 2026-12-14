"use client";

import { useCallback, useEffect, useState } from "react";
import { apiFetch, errorMessage } from "@core/client";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Field } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Alert } from "@/components/ui/misc";

interface SecurityView {
  email: string | null;
  phone: string | null;
  wechatBound: boolean;
  hasPassword: boolean;
}

export default function AccountPage() {
  const [view, setView] = useState<SecurityView | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [phone, setPhone] = useState("");
  const [phonePassword, setPhonePassword] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const load = useCallback(async () => {
    try {
      setView(await apiFetch<SecurityView>("/api/account/security"));
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function run(action: () => Promise<string>) {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      setMessage(await action());
      await load();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  function bindPhone(event: React.FormEvent) {
    event.preventDefault();
    void run(async () => {
      await apiFetch("/api/account/phone", {
        method: "POST",
        body: JSON.stringify({ phone, password: phonePassword || undefined }),
      });
      setPhone("");
      setPhonePassword("");
      return "手机号已绑定，可用手机号 + 密码登录";
    });
  }

  function unbindPhone() {
    void run(async () => {
      await apiFetch("/api/account/phone", { method: "DELETE" });
      return "手机号已解绑";
    });
  }

  function unbindWechat() {
    void run(async () => {
      await apiFetch("/api/account/wechat", { method: "DELETE" });
      return "微信已解绑";
    });
  }

  function savePassword(event: React.FormEvent) {
    event.preventDefault();
    if (newPassword !== confirmPassword) {
      setError("两次输入的新密码不一致");
      return;
    }
    void run(async () => {
      await apiFetch("/api/account/password", {
        method: "POST",
        body: JSON.stringify({
          currentPassword: currentPassword || undefined,
          newPassword,
        }),
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      return view?.hasPassword ? "密码已更新" : "密码已设置，可用密码登录";
    });
  }

  return (
    <div className="container max-w-3xl space-y-5 py-8">
      <div>
        <h1 className="text-2xl font-semibold">账号安全</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          管理登录手机号、微信绑定与登录密码
        </p>
      </div>

      {error ? <Alert tone="danger">{error}</Alert> : null}
      {message ? (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
          {message}
        </div>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">登录方式</CardTitle>
          <CardDescription>至少保留一种可用登录方式，避免无法登录</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          <div className="flex items-center justify-between border-b pb-3">
            <div>
              <p className="font-medium">邮箱</p>
              <p className="text-muted-foreground">{view?.email ?? "未绑定"}</p>
            </div>
            <span className="text-xs text-muted-foreground">
              {view?.email ? "邮箱 + 密码可登录" : "需通过注册流程绑定"}
            </span>
          </div>

          <div className="space-y-3 border-b pb-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-medium">手机号</p>
                <p className="text-muted-foreground">{view?.phone ?? "未绑定"}</p>
              </div>
              {view?.phone ? (
                <Button variant="outline" size="sm" disabled={busy} onClick={unbindPhone}>
                  解绑
                </Button>
              ) : null}
            </div>
            <form className="space-y-3" onSubmit={bindPhone}>
              <Field label={view?.phone ? "更换手机号" : "绑定手机号"}>
                <Input
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  placeholder="13800138000"
                  inputMode="tel"
                />
              </Field>
              {view?.hasPassword ? (
                <Field label="当前密码（确认身份）">
                  <Input
                    type="password"
                    value={phonePassword}
                    onChange={(event) => setPhonePassword(event.target.value)}
                    placeholder="请输入登录密码"
                  />
                </Field>
              ) : null}
              <Button type="submit" size="sm" disabled={busy || !phone}>
                {view?.phone ? "更换" : "绑定"}
              </Button>
            </form>
          </div>

          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium">微信</p>
              <p className="text-muted-foreground">{view?.wechatBound ? "已绑定" : "未绑定"}</p>
            </div>
            {view?.wechatBound ? (
              <Button variant="outline" size="sm" disabled={busy} onClick={unbindWechat}>
                解绑
              </Button>
            ) : (
              <span className="text-xs text-muted-foreground">在登录页使用微信扫码登录后自动绑定</span>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {view?.hasPassword ? "修改登录密码" : "设置登录密码"}
          </CardTitle>
          <CardDescription>
            {view?.hasPassword
              ? "修改后其他设备上的会话仍有效，请妥善保管新密码"
              : "微信登录创建的账号暂无密码，设置后可用手机号 / 邮箱 + 密码登录"}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form className="space-y-3" onSubmit={savePassword}>
            {view?.hasPassword ? (
              <Field label="当前密码">
                <Input
                  type="password"
                  value={currentPassword}
                  onChange={(event) => setCurrentPassword(event.target.value)}
                  autoComplete="current-password"
                />
              </Field>
            ) : null}
            <Field label="新密码">
              <Input
                type="password"
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                autoComplete="new-password"
                placeholder="至少 8 位，含字母和数字"
              />
            </Field>
            <Field label="确认新密码">
              <Input
                type="password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                autoComplete="new-password"
              />
            </Field>
            <Button type="submit" disabled={busy || !newPassword || !confirmPassword}>
              {busy ? "保存中…" : view?.hasPassword ? "更新密码" : "设置密码"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
