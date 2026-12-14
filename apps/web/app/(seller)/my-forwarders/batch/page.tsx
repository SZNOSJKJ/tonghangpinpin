"use client";

import { useState } from "react";
import Link from "next/link";
import { apiFetch, errorMessage } from "@core/client";
import { Alert } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { TBody, TD, TH, THead, TR, Table, TableWrap } from "@/components/ui/table";

interface PreviewRow {
  rowNo: number;
  forwarder: string;
  country: string;
  channel: string;
  divisor: string;
  receivingCity: string;
  destinationPort: string;
  error: string | null;
}

interface BatchResult {
  created: number;
  skipped: number;
  failed: number;
  results: { row: number; status: "CREATED" | "SKIPPED" | "FAILED"; message?: string }[];
}

function downloadTemplate() {
  const content =
    "货代,国家,渠道,体积系数,货代收货城市,目的地港口\n" +
    "深圳市速航国际物流有限公司,美国,美森快船-美国,6000,深圳市,USLAX\n";
  const blob = new Blob([`\uFEFF${content}`], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "货代渠道上传模板.csv";
  link.click();
  URL.revokeObjectURL(url);
}

export default function BatchChannelPage() {
  const [fileName, setFileName] = useState<string | null>(null);
  const [rows, setRows] = useState<PreviewRow[]>([]);
  const [result, setResult] = useState<BatchResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function parseFile(file: File) {
    setError(null);
    setResult(null);
    try {
      const form = new FormData();
      form.append("file", file);
      const data = await apiFetch<{
        rows: {
          rowNo: number;
          forwarder: string;
          country: string;
          channel: string;
          divisor: string;
          receivingCity: string;
          destinationPort: string;
        }[];
      }>("/api/channels/batch/preview", { method: "POST", body: form });
      const parsed = data.rows.map((row): PreviewRow => {
        const value = Number(row.divisor);
        let rowError: string | null = null;
        if (!row.forwarder) rowError = "缺少货代";
        else if (!row.country) rowError = "缺少国家";
        else if (row.channel.length < 2) rowError = "渠道名称至少 2 个字";
        else if (!Number.isFinite(value) || value < 1000 || value > 20000)
          rowError = "体积系数需在 1000-20000";
        return { ...row, error: rowError };
      });
      setRows(parsed);
      setFileName(file.name);
    } catch (err) {
      setRows([]);
      setFileName(null);
      setError(errorMessage(err));
    }
  }

  async function submit() {
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      setResult(
        await apiFetch<BatchResult>("/api/channels/batch", {
          method: "POST",
          body: JSON.stringify({
            rows: rows.map((row) => ({
              forwarder: row.forwarder,
              country: row.country,
              channel: row.channel,
              divisor: Number(row.divisor),
              receivingCity: row.receivingCity || undefined,
              destinationPort: row.destinationPort || undefined,
            })),
          }),
        }),
      );
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const invalidCount = rows.filter((row) => row.error).length;

  return (
    <div className="page-shell space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">批量上传货代渠道</h1>
        <p className="hint mt-1">
          按模板填写后上传，文件需包含「货代、国家、渠道、体积系数」四列，货代收货城市与目的地港口为选填；货代必须是自己提交的货代，导入后渠道立即启用。
        </p>
      </div>

      {error ? <Alert tone="danger">{error}</Alert> : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">模板与文件</CardTitle>
          <CardDescription>
            支持 CSV / TXT / TSV / XLSX / XLS，表头为：货代、国家、渠道、体积系数、货代收货城市、目的地港口（后两列选填）
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" onClick={downloadTemplate}>
              下载模板
            </Button>
            <Link href="/my-forwarders" className="text-sm text-primary hover:underline">
              返回我的货代
            </Link>
          </div>
          <Field label="上传文件">
            <Input
              type="file"
              accept=".csv,.txt,.tsv,.xlsx,.xls"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void parseFile(file);
              }}
            />
          </Field>
          <p className="hint">
            体积系数留空时默认 6000；国家可填中文名（如「美国」）或国家代码；货代收货城市填「深圳」「深圳市」均可，不在平台城市库的城市会留空并提示；Excel 只读取第一个工作表，文件不超过 5MB。
          </p>
        </CardContent>
      </Card>

      {rows.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">解析结果</CardTitle>
            <CardDescription>
              {fileName} · 共 {rows.length} 行
              {invalidCount ? ` · ${invalidCount} 行需修正后才能提交` : ""}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <TableWrap>
              <Table>
                <THead>
                  <TR>
                    <TH>行号</TH>
                    <TH>货代</TH>
                    <TH>国家</TH>
                    <TH>渠道</TH>
                    <TH>体积系数</TH>
                    <TH>货代收货城市</TH>
                    <TH>目的地港口</TH>
                    <TH>校验</TH>
                  </TR>
                </THead>
                <TBody>
                  {rows.map((row) => (
                    <TR key={row.rowNo}>
                      <TD className="text-xs tabular-nums">{row.rowNo}</TD>
                      <TD className="text-xs">{row.forwarder || "-"}</TD>
                      <TD className="text-xs">{row.country || "-"}</TD>
                      <TD className="text-xs">{row.channel || "-"}</TD>
                      <TD className="text-xs tabular-nums">{row.divisor}</TD>
                      <TD className="text-xs">{row.receivingCity || "-"}</TD>
                      <TD className="text-xs">{row.destinationPort || "-"}</TD>
                      <TD className={row.error ? "text-xs text-red-600" : "text-xs text-emerald-600"}>
                        {row.error ?? "通过"}
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </TableWrap>
            <div className="flex flex-wrap items-center gap-2">
              <Button disabled={busy || invalidCount > 0} onClick={submit}>
                {busy ? "导入中…" : `确认导入 ${rows.length} 条`}
              </Button>
              {invalidCount ? (
                <span className="text-xs text-muted-foreground">请修正标红的行后重新上传</span>
              ) : null}
            </div>
          </CardContent>
        </Card>
      ) : null}

      {result ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">导入结果</CardTitle>
            <CardDescription>
              成功 {result.created} 条，跳过 {result.skipped} 条，失败 {result.failed} 条
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {result.failed + result.skipped === 0 && !result.results.some((item) => item.message) ? (
              <Alert tone="success">全部导入成功，已可在拼单广场与发布货件的渠道筛选中选择。</Alert>
            ) : (
              <TableWrap>
                <Table>
                  <THead>
                    <TR>
                      <TH>行号</TH>
                      <TH>结果</TH>
                      <TH>说明</TH>
                    </TR>
                  </THead>
                  <TBody>
                    {result.results
                      .filter((item) => item.status !== "CREATED" || item.message)
                      .map((item) => (
                        <TR key={item.row}>
                          <TD className="text-xs tabular-nums">{item.row}</TD>
                          <TD className="text-xs">
                            {item.status === "SKIPPED" ? "已跳过" : item.status === "FAILED" ? "失败" : "成功"}
                          </TD>
                          <TD className="text-xs text-muted-foreground">{item.message ?? "-"}</TD>
                        </TR>
                      ))}
                  </TBody>
                </Table>
              </TableWrap>
            )}
            <Link href="/my-forwarders" className="text-sm text-primary hover:underline">
              查看我的货代
            </Link>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
