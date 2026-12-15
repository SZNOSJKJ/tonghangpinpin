"use client";

import { useCallback, useEffect, useState } from "react";
import { apiFetch, errorMessage } from "@core/client";
import { formatDateTime } from "@core/constants";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Alert, Empty, Spinner, Dialog } from "@/components/ui/misc";
import { StatusBadge } from "@/components/ui/badge";
import { Table, TableWrap, TBody, TD, TH, THead, TR } from "@/components/ui/table";

interface PriceListRow {
  id: string;
  filePath: string;
  source: string;
  parseStatus: string;
  status: string;
  version: number;
  createdAt: string;
  forwarder: { id: string; name: string } | null;
  uploader: { id: string; company: string | null; email: string } | null;
}

export default function PriceListReviewPage() {
  const [rows, setRows] = useState<PriceListRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [review, setReview] = useState<{ row: PriceListRow; action: "APPROVE" | "REJECT" } | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRows(await apiFetch<PriceListRow[]>("/api/price-lists?scope=review"));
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

  async function submitReview() {
    if (!review) return;
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/price-lists/${review.row.id}/review`, {
        method: "PATCH",
        body: JSON.stringify(review.action === "APPROVE" ? { action: "APPROVE" } : { action: "REJECT", reason }),
      });
      setNotice(review.action === "APPROVE" ? "已通过该价格表" : "已驳回该价格表");
      setReview(null);
      setReason("");
      await load();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page-shell space-y-6">
      <div>
        <h1 className="page-title">价格表审核</h1>
        <p className="hint mt-1">查看卖家提交的价格表并直接审核；通过后该代理下的货件即可在拼单广场展示</p>
      </div>

      {error ? <Alert tone="danger">{error}</Alert> : null}
      {notice ? <Alert tone="success">{notice}</Alert> : null}

      {loading ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Spinner /> 加载中…
        </div>
      ) : rows.length === 0 ? (
        <Empty>没有待审核的价格表</Empty>
      ) : (
        <TableWrap>
          <Table>
            <THead>
              <TR>
                <TH>提交用户</TH>
                <TH>代理</TH>
                <TH>价格表文件</TH>
                <TH>上传时间</TH>
                <TH>状态</TH>
                <TH className="text-right">操作</TH>
              </TR>
            </THead>
            <TBody>
              {rows.map((row) => (
                <TR key={row.id}>
                  <TD>
                    <p className="font-medium">{row.uploader?.company ?? "未填写公司"}</p>
                    <p className="hint mt-0.5">{row.uploader?.email ?? "—"}</p>
                  </TD>
                  <TD className="text-sm">{row.forwarder?.name ?? "未关联代理"}</TD>
                  <TD>
                    <a
                      className="text-sm text-primary hover:underline"
                      href={`/api/price-lists/${row.id}/file`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      查看文件
                    </a>
                    <p className="hint mt-0.5">v{row.version}</p>
                  </TD>
                  <TD className="text-xs">{formatDateTime(row.createdAt)}</TD>
                  <TD>
                    <StatusBadge status={row.status} label="待审核" />
                  </TD>
                  <TD>
                    <div className="flex justify-end gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setReview({ row, action: "REJECT" });
                          setReason("");
                        }}
                      >
                        不通过
                      </Button>
                      <Button size="sm" onClick={() => setReview({ row, action: "APPROVE" })}>
                        通过
                      </Button>
                    </div>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </TableWrap>
      )}

      <Dialog
        open={Boolean(review)}
        title={review?.action === "APPROVE" ? "通过价格表审核" : "驳回价格表"}
        onClose={() => setReview(null)}
        footer={
          <>
            <Button variant="outline" onClick={() => setReview(null)}>
              取消
            </Button>
            <Button
              disabled={busy || (review?.action === "REJECT" && reason.trim().length < 2)}
              onClick={submitReview}
            >
              {busy ? "提交中…" : "确认"}
            </Button>
          </>
        }
      >
        {review?.action === "APPROVE" ? (
          <div className="space-y-3 text-sm">
            <p>
              将「{review.row.uploader?.company ?? review.row.uploader?.email ?? "该卖家"} ·{" "}
              {review.row.forwarder?.name ?? "未关联代理"}」提交的价格表标记为通过。
            </p>
            <Alert tone="info">通过后该代理下的货件即可在拼单广场展示与发起拼单。</Alert>
          </div>
        ) : (
          <div className="space-y-3">
            <Field label="驳回原因">
              <Input value={reason} onChange={(event) => setReason(event.target.value)} placeholder="至少 2 个字" />
            </Field>
          </div>
        )}
      </Dialog>
    </div>
  );
}
