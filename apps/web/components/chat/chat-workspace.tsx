"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { apiFetch, errorMessage } from "@core/client";
import { formatDateTime, CONVERSATION_STATUS_LABELS, SKILL_LABELS } from "@core/constants";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Alert, Dialog, Empty, Spinner } from "@/components/ui/misc";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { cn } from "@core/utils";
import { AttachmentView } from "./attachment-view";
import {
  type ChatAttachment,
  CHAT_ACCEPT,
  CHAT_MAX_BYTES,
  formatBytes,
} from "./attachment-utils";

interface Conversation {
  id: string;
  subject: string;
  matchId: string | null;
  status: string;
  skillTag: string;
  priority: number;
  assignedCsId: string | null;
  lastMessageAt: string;
  createdAt: string;
  lastMessage: { content: string; senderRole: string; createdAt: string } | null;
  seller?: { company: string | null; email: string } | null;
  waitSeconds: number;
}
interface Message {
  id: string;
  senderId: string;
  senderRole: string;
  content: string;
  attachments: ChatAttachment[] | null;
  createdAt: string;
  isMine: boolean;
}

export function ChatWorkspace({ variant }: { variant: "seller" | "cs" }) {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [loadingList, setLoadingList] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const [polling, setPolling] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [newSubject, setNewSubject] = useState("");
  const [newSkill, setNewSkill] = useState("GENERAL");
  const [pending, setPending] = useState<ChatAttachment[]>([]);
  const [uploading, setUploading] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadConversations = useCallback(async () => {
    try {
      const list = await apiFetch<Conversation[]>("/api/conversations");
      setConversations(list);
      setSelectedId((current) => {
        if (current && list.some((item) => item.id === current)) return current;
        const fromUrl =
          typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("c") : null;
        if (fromUrl && list.some((item) => item.id === fromUrl)) return fromUrl;
        return list[0]?.id ?? null;
      });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    void loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    setPending([]);
    if (!selectedId) {
      setMessages([]);
      return;
    }
    setLoadingMessages(true);
    void apiFetch<Message[]>(`/api/conversations/${selectedId}/messages?limit=50`)
      .then((list) => {
        setMessages(list);
        void apiFetch(`/api/conversations/${selectedId}/read`, { method: "POST" }).catch(() => undefined);
      })
      .catch((err) => setError(errorMessage(err)))
      .finally(() => setLoadingMessages(false));
  }, [selectedId]);

  useEffect(() => {
    if (!selectedId) return;
    const source = new EventSource(`/api/conversations/${selectedId}/stream`);
    source.onopen = () => {
      setConnected(true);
      setPolling(false);
    };
    source.onerror = () => {
      setConnected(false);
      // SSE 断开后降级为 3 秒轮询，EventSource 自身仍会尝试重连
      setPolling(true);
    };
    source.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data) as {
          type: string;
          message?: {
            id: string;
            senderId: string;
            senderRole: string;
            content: string;
            attachments?: ChatAttachment[] | null;
            createdAt: string;
          };
          status?: string;
        };
        if (payload.type === "message" && payload.message) {
          const incoming = payload.message;
          setMessages((prev) => {
            if (prev.some((item) => item.id === incoming.id)) return prev;
            return [
              ...prev,
              {
                id: incoming.id,
                senderId: incoming.senderId,
                senderRole: incoming.senderRole,
                content: incoming.content,
                attachments: incoming.attachments ?? null,
                createdAt: incoming.createdAt,
                isMine: false,
              },
            ];
          });
          void loadConversations();
        }
        if (payload.type === "status") {
          void loadConversations();
        }
      } catch {
        // 忽略心跳等非 JSON 消息
      }
    };
    return () => source.close();
  }, [selectedId, loadConversations]);

  useEffect(() => {
    if (!polling || !selectedId) return;
    const timer = setInterval(() => {
      void apiFetch<Message[]>(`/api/conversations/${selectedId}/messages?limit=50`)
        .then((list) => {
          setMessages((prev) => {
            const merged = [...prev];
            list.forEach((item) => {
              if (!merged.some((existing) => existing.id === item.id)) merged.push(item);
            });
            return merged;
          });
          void loadConversations();
        })
        .catch(() => undefined);
    }, 3000);
    return () => clearInterval(timer);
  }, [polling, selectedId, loadConversations]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  function removePending(ref: string) {
    setPending((prev) => prev.filter((a) => a.ref !== ref));
  }

  async function handleFiles(files: FileList | null) {
    if (!selectedId || !files || files.length === 0) return;
    const list = Array.from(files);
    const tooBig = list.find((f) => f.size > CHAT_MAX_BYTES);
    if (tooBig) {
      setError(`文件「${tooBig.name}」超过 10MB`);
      return;
    }
    if (pending.length + list.length > 5) {
      setError("每条消息最多 5 个附件");
      return;
    }
    setError(null);
    setUploading(true);
    try {
      const uploaded: ChatAttachment[] = [];
      for (const file of list) {
        const fd = new FormData();
        fd.append("file", file);
        const att = await apiFetch<ChatAttachment>(`/api/conversations/${selectedId}/attachments`, {
          method: "POST",
          body: fd,
        });
        uploaded.push(att);
      }
      setPending((prev) => [...prev, ...uploaded]);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function send() {
    const content = draft.trim();
    if (!selectedId || (!content && pending.length === 0) || uploading) return;
    const outgoing = pending;
    setDraft("");
    setPending([]);
    try {
      const created = await apiFetch<{
        id: string;
        createdAt: string;
        content: string;
        attachments: ChatAttachment[] | null;
      }>(`/api/conversations/${selectedId}/messages`, {
        method: "POST",
        body: JSON.stringify({ content, attachments: outgoing, clientMsgId: crypto.randomUUID() }),
      });
      setMessages((prev) =>
        prev.some((item) => item.id === created.id)
          ? prev
          : [
              ...prev,
              {
                id: created.id,
                senderId: "me",
                senderRole: variant === "seller" ? "SELLER" : "CS",
                content: created.content,
                attachments: created.attachments ?? outgoing,
                createdAt: created.createdAt,
                isMine: true,
              },
            ],
      );
      void loadConversations();
    } catch (err) {
      setDraft(content);
      setPending(outgoing);
      setError(errorMessage(err));
    }
  }

  async function claim() {
    if (!selectedId) return;
    setBusy("claim");
    setError(null);
    try {
      await apiFetch(`/api/conversations/${selectedId}/claim`, { method: "POST" });
      await loadConversations();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  async function close() {
    if (!selectedId) return;
    setBusy("close");
    setError(null);
    try {
      await apiFetch(`/api/conversations/${selectedId}/close`, { method: "POST" });
      await loadConversations();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  async function createConversation() {
    setBusy("create");
    setError(null);
    try {
      const result = await apiFetch<{ conversation: Conversation; message: string }>("/api/conversations", {
        method: "POST",
        body: JSON.stringify({ subject: newSubject || "咨询", skillTag: newSkill }),
      });
      setCreateOpen(false);
      setNewSubject("");
      setSelectedId(result.conversation.id);
      await loadConversations();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  const selected = conversations.find((item) => item.id === selectedId) ?? null;

  return (
    <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
      <div className="flex max-h-[calc(100vh-9rem)] flex-col rounded-xl border bg-card">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <div>
            <p className="text-sm font-semibold">会话列表</p>
            <p className="hint">{conversations.length} 个会话</p>
          </div>
          {variant === "seller" ? (
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              新建咨询
            </Button>
          ) : null}
        </div>
        <div className="flex-1 overflow-y-auto">
          {loadingList ? (
            <div className="flex items-center gap-2 p-4 text-sm text-muted-foreground">
              <Spinner /> 加载中…
            </div>
          ) : conversations.length === 0 ? (
            <div className="p-4">
              <Empty>{variant === "seller" ? "暂无咨询，点击「新建咨询」" : "暂无待接入会话"}</Empty>
            </div>
          ) : (
            conversations.map((conversation) => (
              <button
                key={conversation.id}
                type="button"
                onClick={() => setSelectedId(conversation.id)}
                className={cn(
                  "w-full border-b px-4 py-3 text-left transition-colors hover:bg-muted/60",
                  conversation.id === selectedId ? "bg-muted" : "",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-sm font-medium">{conversation.subject}</p>
                  <StatusBadge
                    status={conversation.status}
                    label={CONVERSATION_STATUS_LABELS[conversation.status]}
                  />
                </div>
                <p className="hint mt-1 truncate">
                  {variant === "cs" && conversation.seller
                    ? `${conversation.seller.company ?? conversation.seller.email} · `
                    : ""}
                  {conversation.lastMessage?.content ?? "暂无消息"}
                </p>
                <p className="hint">
                  {SKILL_LABELS[conversation.skillTag] ?? conversation.skillTag} ·{" "}
                  {formatDateTime(conversation.lastMessageAt)}
                </p>
              </button>
            ))
          )}
        </div>
      </div>

      <div className="flex max-h-[calc(100vh-9rem)] flex-col rounded-xl border bg-card">
        {!selected ? (
          <div className="flex flex-1 items-center justify-center">
            <Empty>选择左侧会话开始沟通</Empty>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
              <div>
                <p className="text-sm font-semibold">{selected.subject}</p>
                <p className="hint">
                  {CONVERSATION_STATUS_LABELS[selected.status]} · {SKILL_LABELS[selected.skillTag]} ·{" "}
                  {selected.matchId ? `关联拼单` : "一般咨询"}
                  {connected ? " · 实时连接中" : polling ? " · 已切换为轮询（3 秒）" : " · 重连中"}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {variant === "cs" && selected.status === "OPEN" ? (
                  <Button size="sm" disabled={busy === "claim"} onClick={claim}>
                    {busy === "claim" ? "接入中…" : "接入会话"}
                  </Button>
                ) : null}
                {selected.status !== "CLOSED" ? (
                  <Button size="sm" variant="outline" disabled={busy === "close"} onClick={close}>
                    结束会话
                  </Button>
                ) : null}
              </div>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
              {loadingMessages ? (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Spinner /> 加载消息…
                </div>
              ) : messages.length === 0 ? (
                <Empty>还没有消息，先打个招呼吧</Empty>
              ) : (
                messages.map((message) => (
                  <div key={message.id} className={cn("flex", message.isMine ? "justify-end" : "justify-start")}>
                    <div
                      className={cn(
                        "max-w-[75%] rounded-xl px-3 py-2 text-sm",
                        message.isMine ? "bg-primary text-primary-foreground" : "bg-muted",
                      )}
                    >
                      {message.content ? (
                        <p className="whitespace-pre-wrap break-words">{message.content}</p>
                      ) : null}
                      {message.attachments?.length ? (
                        <div className={message.content ? "mt-1.5" : undefined}>
                          <AttachmentView
                            attachments={message.attachments}
                            conversationId={selectedId ?? ""}
                            isMine={message.isMine}
                          />
                        </div>
                      ) : null}
                      <p className={cn("mt-1 text-[10px]", message.isMine ? "text-primary-foreground/70" : "hint")}>
                        {message.senderRole === "SELLER" ? "卖家" : "客服"} · {formatDateTime(message.createdAt)}
                      </p>
                    </div>
                  </div>
                ))
              )}
              <div ref={bottomRef} />
            </div>

            {error ? (
              <div className="px-4 pb-2">
                <Alert tone="danger">{error}</Alert>
              </div>
            ) : null}

            <div className="border-t p-3">
              {selected.status === "CLOSED" ? (
                <p className="hint text-center">会话已结束，如有新问题请新建咨询</p>
              ) : (
                <>
                  {pending.length > 0 ? (
                    <div className="mb-2 flex flex-wrap gap-1.5">
                      {pending.map((att) => (
                        <span
                          key={att.ref}
                          className="inline-flex items-center gap-1 rounded-md border bg-muted px-2 py-1 text-xs"
                        >
                          <span className="max-w-[160px] truncate">{att.name}</span>
                          <span className="hint">{formatBytes(att.size)}</span>
                          <button
                            type="button"
                            onClick={() => removePending(att.ref)}
                            className="text-muted-foreground hover:text-destructive"
                            aria-label="移除附件"
                          >
                            ✕
                          </button>
                        </span>
                      ))}
                    </div>
                  ) : null}
                  <form
                    className="flex items-center gap-2"
                    onSubmit={(event) => {
                      event.preventDefault();
                      void send();
                    }}
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept={CHAT_ACCEPT}
                      multiple
                      className="hidden"
                      onChange={(event) => void handleFiles(event.target.files)}
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={uploading}
                      className="shrink-0 rounded-md border p-2 text-muted-foreground hover:bg-muted disabled:opacity-50"
                      aria-label="上传附件"
                      title="上传附件（图片/文档/压缩包，单个≤10MB）"
                    >
                      {uploading ? (
                        <Spinner className="h-4 w-4" />
                      ) : (
                        <svg
                          className="h-4 w-4"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 17.99 8.8l-8.58 8.57a2 2 0 0 1-2.83-2.83l8.49-8.49" />
                        </svg>
                      )}
                    </button>
                    <Input
                      value={draft}
                      onChange={(event) => setDraft(event.target.value)}
                      placeholder={pending.length > 0 ? "可加文字说明（可选），Enter 发送" : "输入消息，Enter 发送"}
                      maxLength={2000}
                    />
                    <Button
                      type="submit"
                      disabled={uploading || (!draft.trim() && pending.length === 0)}
                    >
                      发送
                    </Button>
                  </form>
                </>
              )}
            </div>
          </>
        )}
      </div>

      <Dialog
        open={createOpen}
        title="新建咨询"
        onClose={() => setCreateOpen(false)}
        footer={
          <>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              取消
            </Button>
            <Button disabled={busy === "create" || !newSubject.trim()} onClick={createConversation}>
              {busy === "create" ? "创建中…" : "创建"}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <p className="hint mb-1">主题</p>
            <Input
              value={newSubject}
              onChange={(event) => setNewSubject(event.target.value)}
              placeholder="例如：美国渠道运费问题"
            />
          </div>
          <div>
            <p className="hint mb-1">问题类型</p>
            <select
              className="h-10 w-full rounded-md border px-3 text-sm"
              value={newSkill}
              onChange={(event) => setNewSkill(event.target.value)}
            >
              <option value="GENERAL">综合</option>
              <option value="FEES">费用</option>
              <option value="LOGISTICS">物流</option>
              <option value="INSURANCE">保险</option>
            </select>
          </div>
          <p className="hint">
            系统按客服负载、是否服务过你、今日派单公平度自动分配；90 秒未接入会提醒，180 秒强制派单。
          </p>
          <Badge tone="info">SSE 实时推送，不使用轮询</Badge>
        </div>
      </Dialog>
    </div>
  );
}
