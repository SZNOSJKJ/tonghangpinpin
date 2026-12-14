"use client";

import { useCallback, useEffect, useState } from "react";
import { apiFetch, errorMessage } from "@core/client";
import { formatDate } from "@core/constants";
import { Alert, Dialog, Empty, Select, Spinner } from "@/components/ui/misc";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field } from "@/components/ui/label";
import { Input, Textarea } from "@/components/ui/input";
import { TBody, TD, TH, THead, TR, Table, TableWrap } from "@/components/ui/table";

interface ForwarderRow {
  id: string;
  name: string;
  contact: string | null;
  source: string;
  status: string;
  remark: string | null;
  channels: number;
  createdAt: string;
}

interface Country {
  id: string;
  nameCn: string;
}

interface ReceivingCity {
  id: string;
  name: string;
}

interface Port {
  id: string;
  nameCn: string;
  code: string;
}

interface MyChannel {
  id: string;
  name: string;
  forwarderId: string;
  countryName: string;
  divisor: string;
  active: boolean;
  shipments: number;
}

const STATUS_LABELS: Record<string, string> = {
  PENDING: "待审核",
  APPROVED: "已通过",
  REJECTED: "已驳回",
};

const EMPTY_CHANNEL_FORM = {
  forwarderId: "",
  countryId: "",
  name: "",
  divisor: "6000",
  receivingCityId: "",
  destinationPortId: "",
};

export default function MyForwardersPage() {
  const [rows, setRows] = useState<ForwarderRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", contact: "", remark: "" });
  const [busy, setBusy] = useState(false);

  const [channelOpen, setChannelOpen] = useState(false);
  const [channelBusy, setChannelBusy] = useState(false);
  const [countries, setCountries] = useState<Country[]>([]);
  const [cities, setCities] = useState<ReceivingCity[]>([]);
  const [ports, setPorts] = useState<Port[]>([]);
  const [channelForm, setChannelForm] = useState(EMPTY_CHANNEL_FORM);

  const [channelsOpen, setChannelsOpen] = useState(false);
  const [channelRows, setChannelRows] = useState<MyChannel[]>([]);
  const [channelLoading, setChannelLoading] = useState(false);
  const [channelTitle, setChannelTitle] = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRows(await apiFetch<ForwarderRow[]>("/api/forwarders"));
      setError(null);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    void apiFetch<Country[]>("/api/countries")
      .then(setCountries)
      .catch(() => setCountries([]));
    void apiFetch<ReceivingCity[]>("/api/receiving-cities")
      .then(setCities)
      .catch(() => setCities([]));
  }, []);

  useEffect(() => {
    if (!channelForm.countryId) {
      setPorts([]);
      return;
    }
    void apiFetch<Port[]>(`/api/ports?countryId=${encodeURIComponent(channelForm.countryId)}`)
      .then(setPorts)
      .catch(() => setPorts([]));
  }, [channelForm.countryId]);

  async function submit() {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await apiFetch("/api/forwarders", {
        method: "POST",
        body: JSON.stringify({
          name: form.name,
          contact: form.contact || undefined,
          remark: form.remark || undefined,
        }),
      });
      setForm({ name: "", contact: "", remark: "" });
      setNotice("已提交，平台审核通过后该货代将加入平台货代库");
      await load();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  function patchChannel(
    key: "forwarderId" | "countryId" | "name" | "divisor" | "receivingCityId" | "destinationPortId",
    value: string,
  ) {
    setChannelForm((prev) =>
      key === "countryId" ? { ...prev, countryId: value, destinationPortId: "" } : { ...prev, [key]: value },
    );
  }

  async function submitChannel() {
    setChannelBusy(true);
    setError(null);
    setNotice(null);
    try {
      await apiFetch("/api/channels", {
        method: "POST",
        body: JSON.stringify({
          forwarderId: channelForm.forwarderId,
          countryId: channelForm.countryId,
          name: channelForm.name,
          divisor: Number(channelForm.divisor),
          receivingCityId: channelForm.receivingCityId || undefined,
          destinationPortId: channelForm.destinationPortId || undefined,
        }),
      });
      setChannelOpen(false);
      setChannelForm(EMPTY_CHANNEL_FORM);
      setNotice("渠道已录入并启用，可在拼单广场与发布货件的筛选条件中选择");
      await load();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setChannelBusy(false);
    }
  }

  async function openChannels(forwarderId: string, name: string) {
    setChannelsOpen(true);
    setChannelTitle(name);
    setChannelLoading(true);
    setError(null);
    try {
      const all = await apiFetch<MyChannel[]>("/api/channels/mine");
      setChannelRows(all.filter((item) => item.forwarderId === forwarderId));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setChannelLoading(false);
    }
  }

  async function deleteChannel(channel: MyChannel) {
    if (!window.confirm(`确定删除渠道「${channel.name}」？删除后不可恢复。`)) return;
    setDeletingId(channel.id);
    setError(null);
    setNotice(null);
    try {
      await apiFetch(`/api/channels/${channel.id}`, { method: "DELETE" });
      setChannelRows((prev) => prev.filter((item) => item.id !== channel.id));
      setNotice("渠道已删除");
      await load();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setDeletingId(null);
    }
  }

  const selectableForwarders = rows.filter((row) => row.status !== "REJECTED");
  const channelValid =
    Boolean(channelForm.forwarderId && channelForm.countryId) && channelForm.name.trim().length >= 2;

  return (
    <div className="page-shell space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">我的货代</h1>
          <p className="hint mt-1">
            平台货代库中没有的货代，可在此提交；审核通过后加入公共货代库。也可直接为自己提交的货代录入渠道，录入后即可在拼单广场与发布货件中选择。
          </p>
        </div>
        <Button onClick={() => setChannelOpen(true)}>新增货代渠道</Button>
      </div>

      {error ? <Alert tone="danger">{error}</Alert> : null}
      {notice ? <Alert tone="success">{notice}</Alert> : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">提交缺失货代</CardTitle>
          <CardDescription>请填写货代公司名称与联系方式，便于平台核实与配置渠道</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <Field label="货代名称">
            <Input
              required
              value={form.name}
              onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
              placeholder="深圳市某某国际物流有限公司"
            />
          </Field>
          <Field label="联系人 / 电话">
            <Input
              value={form.contact}
              onChange={(event) => setForm((prev) => ({ ...prev, contact: event.target.value }))}
              placeholder="张三 13800000000"
            />
          </Field>
          <Field label="补充说明" className="sm:col-span-2">
            <Textarea
              rows={3}
              value={form.remark}
              onChange={(event) => setForm((prev) => ({ ...prev, remark: event.target.value }))}
              placeholder="如：常用渠道、合作情况、价格表获取方式等"
            />
          </Field>
          <div className="sm:col-span-2">
            <Button disabled={busy || form.name.trim().length < 2} onClick={submit}>
              {busy ? "提交中…" : "提交审核"}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">我提交的货代</CardTitle>
          <CardDescription>审核通过后再录入渠道更稳妥；自己录入的渠道会立即出现在筛选条件中</CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center gap-2 p-8 text-sm text-muted-foreground">
              <Spinner /> 加载中…
            </div>
          ) : rows.length === 0 ? (
            <Empty>还没有提交记录</Empty>
          ) : (
            <TableWrap>
              <Table>
                <THead>
                  <TR>
                    <TH>货代名称</TH>
                    <TH>联系人</TH>
                    <TH>状态</TH>
                    <TH>渠道数</TH>
                    <TH>说明 / 驳回原因</TH>
                    <TH>提交时间</TH>
                    <TH>操作</TH>
                  </TR>
                </THead>
                <TBody>
                  {rows.map((row) => (
                    <TR key={row.id}>
                      <TD className="font-medium">{row.name}</TD>
                      <TD className="text-xs">{row.contact ?? "-"}</TD>
                      <TD>
                        <StatusBadge status={row.status} label={STATUS_LABELS[row.status] ?? row.status} />
                      </TD>
                      <TD className="text-xs tabular-nums">{row.channels}</TD>
                      <TD className="max-w-[260px] text-xs text-muted-foreground">{row.remark ?? "-"}</TD>
                      <TD className="text-xs">{formatDate(row.createdAt)}</TD>
                      <TD>
                        <Button variant="ghost" size="sm" onClick={() => void openChannels(row.id, row.name)}>
                          渠道
                        </Button>
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </TableWrap>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={channelOpen}
        title="新增货代渠道"
        onClose={() => setChannelOpen(false)}
        footer={
          <>
            <Button variant="outline" onClick={() => setChannelOpen(false)}>
              取消
            </Button>
            <Button disabled={channelBusy || !channelValid} onClick={submitChannel}>
              {channelBusy ? "保存中…" : "保存并启用"}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          {selectableForwarders.length === 0 ? (
            <Alert tone="warning">请先在上方提交货代，提交后即可为其录入渠道。</Alert>
          ) : null}
          <Field label="货代">
            <Select value={channelForm.forwarderId} onChange={(event) => patchChannel("forwarderId", event.target.value)}>
              <option value="">请选择</option>
              {selectableForwarders.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.name}
                  {row.status === "APPROVED" ? "" : "（待审核）"}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="目的国">
            <Select value={channelForm.countryId} onChange={(event) => patchChannel("countryId", event.target.value)}>
              <option value="">请选择</option>
              {countries.map((country) => (
                <option key={country.id} value={country.id}>
                  {country.nameCn}
                </option>
              ))}
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="货代收货城市">
              <Select
                value={channelForm.receivingCityId}
                onChange={(event) => patchChannel("receivingCityId", event.target.value)}
              >
                <option value="">{cities.length ? "不填写" : "后台暂未配置城市"}</option>
                {cities.map((city) => (
                  <option key={city.id} value={city.id}>
                    {city.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="目的地港口">
              <Select
                value={channelForm.destinationPortId}
                onChange={(event) => patchChannel("destinationPortId", event.target.value)}
                disabled={!channelForm.countryId}
              >
                <option value="">{channelForm.countryId ? "不填写" : "请先选择目的国"}</option>
                {ports.map((port) => (
                  <option key={port.id} value={port.id}>
                    {port.code} · {port.nameCn}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="渠道名称">
              <Input
                value={channelForm.name}
                onChange={(event) => patchChannel("name", event.target.value)}
                placeholder="美森快船-美国"
              />
            </Field>
            <Field label="计抛系数">
              <Input
                type="number"
                value={channelForm.divisor}
                onChange={(event) => patchChannel("divisor", event.target.value)}
              />
            </Field>
          </div>
          <p className="hint">
            保存后渠道立即启用，可在「拼单广场」与「发布货件」的渠道筛选中选择；价格档位在上传价格表后由系统补齐。
          </p>
        </div>
      </Dialog>

      <Dialog
        open={channelsOpen}
        title={`渠道管理 · ${channelTitle}`}
        onClose={() => setChannelsOpen(false)}
        footer={
          <Button variant="outline" onClick={() => setChannelsOpen(false)}>
            关闭
          </Button>
        }
      >
        {channelLoading ? (
          <div className="flex items-center gap-2 p-6 text-sm text-muted-foreground">
            <Spinner /> 加载中…
          </div>
        ) : channelRows.length === 0 ? (
          <Empty>该货代下还没有录入渠道</Empty>
        ) : (
          <TableWrap>
            <Table>
              <THead>
                <TR>
                  <TH>渠道</TH>
                  <TH>目的国</TH>
                  <TH>体积系数</TH>
                  <TH>货件</TH>
                  <TH>操作</TH>
                </TR>
              </THead>
              <TBody>
                {channelRows.map((channel) => (
                  <TR key={channel.id}>
                    <TD className="text-xs font-medium">{channel.name}</TD>
                    <TD className="text-xs">{channel.countryName}</TD>
                    <TD className="text-xs tabular-nums">{channel.divisor}</TD>
                    <TD className="text-xs tabular-nums">{channel.shipments}</TD>
                    <TD>
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={deletingId === channel.id}
                        onClick={() => void deleteChannel(channel)}
                      >
                        {deletingId === channel.id ? "删除中…" : "删除"}
                      </Button>
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </TableWrap>
        )}
      </Dialog>
    </div>
  );
}
