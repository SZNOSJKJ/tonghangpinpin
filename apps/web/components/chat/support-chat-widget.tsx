"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { apiFetch, errorMessage } from "@core/client";
import { formatDateTime, CONVERSATION_STATUS_LABELS } from "@core/constants";
import { Button } from "@/components/ui/button";
import { SupportMascot } from "./support-mascot";
import { Input } from "@/components/ui/input";
import { Alert, Spinner } from "@/components/ui/misc";
import { cn } from "@core/utils";
import { AttachmentView } from "./attachment-view";
import {
  type ChatAttachment,
  CHAT_ACCEPT,
  CHAT_MAX_BYTES,
  formatBytes,
} from "./attachment-utils";

interface ConversationSummary {
  id: string;
  subject: string;
  status: string;
  lastMessageAt: string;
  lastMessage: { content: string; senderRole: string; createdAt: string } | null;
}

interface ChatMessage {
  id: string;
  senderId: string;
  senderRole: string;
  content: string;
  attachments: ChatAttachment[] | null;
  createdAt: string;
  isMine: boolean;
}

interface SupportChatWidgetProps {
  /** 当前页面名称，用于会话主题与标题展示 */
  context: string;
}

/**
 * 拼单页面悬浮客服窗：复用 /api/conversations 会话体系，
 * 有进行中的会话时优先续聊，没有则首条消息时自动创建会话并排队分配客服。
 */
export function SupportChatWidget({ context }: SupportChatWidgetProps) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState<ConversationSummary | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const [polling, setPolling] = useState(false);
  const [unread, setUnread] = useState(false);
  const [pending, setPending] = useState<ChatAttachment[]>([]);
  const [uploading, setUploading] = useState(false);
  const seenAtRef = useRef(0);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const convIdRef = useRef<string | null>(null);

  const loadSummary = useCallback(async () => {
    const list = await apiFetch<ConversationSummary[]>("/api/conversations");
    const current = list.find((item) => item.status !== "CLOSED") ?? null;
    setActive(current);
    if (!open) {
      setUnread(
        Boolean(
          current?.lastMessage?.senderRole === "CS" &&
            new Date(current.lastMessageAt).getTime() > seenAtRef.current,
        ),
      );
    }
    return current;
  }, [open]);

  useEffect(() => {
    void loadSummary().catch(() => undefined);
    const timer = setInterval(() => {
      void loadSummary().catch(() => undefined);
    }, 15000);
    return () => clearInterval(timer);
  }, [loadSummary]);

  useEffect(() => {
    if (!open || !active) {
      setMessages([]);
      return;
    }
    const conversationId = active.id;
    convIdRef.current = conversationId;
    setLoadingMessages(true);
    void apiFetch<ChatMessage[]>(`/api/conversations/${conversationId}/messages?limit=50`)
      .then((list) => {
        setMessages(list);
        void apiFetch(`/api/conversations/${conversationId}/read`, { method: "POST" }).catch(() => undefined);
        seenAtRef.current = Date.now();
        setUnread(false);
      })
      .catch((err) => setError(errorMessage(err)))
      .finally(() => setLoadingMessages(false));
  }, [open, active]);

  useEffect(() => {
    if (!open || !active) return;
    const source = new EventSource(`/api/conversations/${active.id}/stream`);
    source.onopen = () => {
      setConnected(true);
      setPolling(false);
    };
    source.onerror = () => {
      setConnected(false);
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
          if (incoming.senderRole === "CS") {
            void apiFetch(`/api/conversations/${active.id}/read`, { method: "POST" }).catch(() => undefined);
          }
          void loadSummary().catch(() => undefined);
        }
        if (payload.type === "status") {
          void loadSummary().catch(() => undefined);
        }
      } catch {
        // 心跳等非 JSON 事件忽略
      }
    };
    return () => source.close();
  }, [open, active, loadSummary]);

  useEffect(() => {
    if (!polling || !open || !active) return;
    const timer = setInterval(() => {
      void apiFetch<ChatMessage[]>(`/api/conversations/${active.id}/messages?limit=50`)
        .then((list) => {
          setMessages((prev) => {
            const merged = [...prev];
            list.forEach((item) => {
              if (!merged.some((existing) => existing.id === item.id)) merged.push(item);
            });
            return merged;
          });
        })
        .catch(() => undefined);
    }, 3000);
    return () => clearInterval(timer);
  }, [polling, open, active]);

  useEffect(() => {
    if (!open) return;
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, open]);

  async function openPanel() {
    setOpen(true);
    setError(null);
    seenAtRef.current = Date.now();
    setUnread(false);
    await loadSummary().catch(() => undefined);
  }

  /** 确保有进行中的会话；首条消息/首个附件时自动创建。用 ref 避免同一 tick 重复创建。 */
  async function ensureConversation(): Promise<string> {
    if (active?.id) {
      convIdRef.current = active.id;
      return active.id;
    }
    if (convIdRef.current) return convIdRef.current;
    const created = await apiFetch<{ conversation: ConversationSummary }>("/api/conversations", {
      method: "POST",
      body: JSON.stringify({ subject: `${context}咨询`, skillTag: "GENERAL" }),
    });
    convIdRef.current = created.conversation.id;
    setActive(created.conversation);
    return created.conversation.id;
  }

  function removePending(ref: string) {
    setPending((prev) => prev.filter((a) => a.ref !== ref));
  }

  async function handleFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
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
      const conversationId = await ensureConversation();
      const uploaded: ChatAttachment[] = [];
      for (const file of list) {
        const fd = new FormData();
        fd.append("file", file);
        const att = await apiFetch<ChatAttachment>(`/api/conversations/${conversationId}/attachments`, {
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
    if ((!content && pending.length === 0) || sending || uploading) return;
    setSending(true);
    setError(null);
    const outgoing = pending;
    try {
      const conversationId = await ensureConversation();
      const created = await apiFetch<{
        id: string;
        content: string;
        attachments: ChatAttachment[] | null;
        createdAt: string;
      }>(`/api/conversations/${conversationId}/messages`, {
        method: "POST",
        body: JSON.stringify({ content, attachments: outgoing, clientMsgId: crypto.randomUUID() }),
      });
      setDraft("");
      setPending([]);
      setMessages((prev) =>
        prev.some((item) => item.id === created.id)
          ? prev
          : [
              ...prev,
              {
                id: created.id,
                senderId: "me",
                senderRole: "SELLER",
                content: created.content,
                attachments: created.attachments ?? outgoing,
                createdAt: created.createdAt,
                isMine: true,
              },
            ],
      );
      void loadSummary().catch(() => undefined);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSending(false);
    }
  }

  const statusLabel = active ? CONVERSATION_STATUS_LABELS[active.status] ?? active.status : null;

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => void openPanel()}
        aria-label="打开在线客服"
        className="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 rounded-full border border-border/80 bg-card py-1.5 pl-1.5 pr-4 text-sm font-medium text-primary shadow-card transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-card-hover"
      >
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10">
          <SupportMascot size={30} />
        </span>
        在线客服
        {unread ? <span className="h-2 w-2 rounded-full bg-red-500" aria-label="有新回复" /> : null}
      </button>
    );
  }

  return (
    <div className="fixed bottom-6 right-6 z-50 flex h-[480px] w-[min(360px,calc(100vw-3rem))] flex-col overflow-hidden rounded-xl border bg-card shadow-2xl">
      <div className="flex items-center justify-between border-b px-3 py-2">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10">
            <SupportMascot size={24} waving={false} />
          </span>
          <div>
            <p className="text-sm font-semibold">在线客服 · {context}</p>
            <p className="hint">
              {active
                ? `${statusLabel} · ${connected ? "实时连接中" : polling ? "已切换为轮询（3 秒）" : "重连中"}`
                : "有问题请留言，客服会尽快接入"}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label="收起客服窗口"
          className="rounded-md px-2 py-1 text-sm text-muted-foreground hover:bg-muted"
        >
          收起
        </button>
      </div>

      <div className="flex-1 space-y-2 overflow-y-auto px-3 py-3">
        {!active && messages.length === 0 ? (
          <div className="rounded-lg bg-muted px-3 py-2 text-sm">
            您好，这里是{context}客服。请描述您遇到的问题，我们会尽快回复。
          </div>
        ) : null}
        {loadingMessages ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Spinner /> 加载消息…
          </div>
        ) : (
          messages.map((message) => (
            <div key={message.id} className={cn("flex", message.isMine ? "justify-end" : "justify-start")}>
              <div
                className={cn(
                  "max-w-[85%] rounded-lg px-3 py-2 text-sm",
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
                      conversationId={active?.id ?? ""}
                      isMine={message.isMine}
                      compact
                    />
                  </div>
                ) : null}
                <p className={cn("mt-1 text-xs", message.isMine ? "text-primary-foreground/70" : "hint")}>
                  {message.isMine ? "我" : "客服"} · {formatDateTime(message.createdAt)}
                </p>
              </div>
            </div>
          ))
        )}
        <div ref={bottomRef} />
      </div>

      {error ? (
        <div className="px-3 pb-2">
          <Alert tone="danger">{error}</Alert>
        </div>
      ) : null}

      <div className="border-t p-2">
        {pending.length > 0 ? (
          <div className="mb-2 flex flex-wrap gap-1.5">
            {pending.map((att) => (
              <span
                key={att.ref}
                className="inline-flex items-center gap-1 rounded-md border bg-muted px-2 py-1 text-xs"
              >
                <span className="max-w-[120px] truncate">{att.name}</span>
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
            disabled={uploading || sending}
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
            disabled={sending}
          />
          <Button
            type="submit"
            size="sm"
            disabled={sending || uploading || (!draft.trim() && pending.length === 0)}
          >
            {sending ? "发送中…" : "发送"}
          </Button>
        </form>
      </div>
    </div>
  );
}
