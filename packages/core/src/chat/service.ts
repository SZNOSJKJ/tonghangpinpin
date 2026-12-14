import type { Prisma } from "@prisma/client";
import { prisma } from "../db";
import { ApiError } from "../api";
import type { SessionUser } from "../auth";
import { publishChatEvent } from "../bus";

/** 聊天附件元数据，存于 Message.attachments (Json 数组) */
export interface ChatAttachment {
  ref: string;
  name: string;
  size: number;
  contentType: string;
}

function normalizeAttachments(value: unknown): ChatAttachment[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const list: ChatAttachment[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const a = item as Record<string, unknown>;
    if (typeof a.ref !== "string" || typeof a.name !== "string") continue;
    list.push({
      ref: a.ref.slice(0, 500),
      name: a.name.slice(0, 255),
      size: typeof a.size === "number" ? Math.max(0, Math.floor(a.size)) : 0,
      contentType: typeof a.contentType === "string" ? a.contentType.slice(0, 100) : "application/octet-stream",
    });
  }
  return list.length > 0 ? list : undefined;
}

export const conversationInclude = {
  user: { select: { id: true, email: true, company: true } },
  messages: { orderBy: { createdAt: "desc" as const }, take: 1 },
} as const;

export function serializeConversation(
  conversation: {
    id: string;
    userId: string;
    matchId: string | null;
    subject: string;
    status: string;
    skillTag: string;
    priority: number;
    assignedCsId: string | null;
    assignedAt: Date | null;
    csOffline: boolean;
    lastMessageAt: Date;
    createdAt: Date;
    messages: { content: string; senderRole: string; createdAt: Date }[];
    user?: { company: string | null; email: string | null } | null;
  },
  viewerRole: string,
) {
  const last = conversation.messages[0];
  return {
    id: conversation.id,
    subject: conversation.subject,
    matchId: conversation.matchId,
    status: conversation.status,
    skillTag: conversation.skillTag,
    priority: conversation.priority,
    assignedCsId: conversation.assignedCsId,
    assignedAt: conversation.assignedAt?.toISOString() ?? null,
    csOffline: conversation.csOffline,
    lastMessageAt: conversation.lastMessageAt.toISOString(),
    createdAt: conversation.createdAt.toISOString(),
    lastMessage: last
      ? {
          content: last.content.length > 60 ? `${last.content.slice(0, 60)}…` : last.content,
          senderRole: last.senderRole,
          createdAt: last.createdAt.toISOString(),
        }
      : null,
    seller: viewerRole === "SELLER" ? undefined : conversation.user
      ? { company: conversation.user.company, email: conversation.user.email ?? "" }
      : null,
    waitSeconds: Math.max(0, Math.floor((Date.now() - conversation.createdAt.getTime()) / 1000)),
  };
}

export async function assertConversationAccess(
  user: SessionUser,
  conversationId: string,
  opts?: { write?: boolean },
) {
  const conversation = await prisma.conversation.findUnique({ where: { id: conversationId } });
  if (!conversation) throw new ApiError(404, "CONVERSATION_NOT_FOUND", "会话不存在");

  if (user.role === "ADMIN") return conversation;
  if (user.role === "SELLER") {
    if (conversation.userId !== user.id) throw new ApiError(403, "FORBIDDEN", "无权访问该会话");
    return conversation;
  }

  const agent = await prisma.csAgent.findUnique({ where: { userId: user.id } });
  const isAssigned = Boolean(agent) && conversation.assignedCsId === agent?.id;
  if (opts?.write) {
    if (!isAssigned) throw new ApiError(409, "NOT_ASSIGNED", "请先接入会话后再回复");
    return conversation;
  }
  if (!isAssigned && conversation.status !== "OPEN") {
    throw new ApiError(403, "FORBIDDEN", "无权访问该会话");
  }
  return conversation;
}

export async function appendMessage(params: {
  conversationId: string;
  senderId: string;
  senderRole: "SELLER" | "CS";
  content: string;
  clientMsgId?: string | null;
  attachments?: ChatAttachment[];
}) {
  const content = (params.content ?? "").trim();
  const attachments = normalizeAttachments(params.attachments);
  if (!content && !attachments) {
    throw new ApiError(422, "EMPTY_MESSAGE", "消息内容或附件不能为空");
  }
  if (content.length > 2000) throw new ApiError(422, "MESSAGE_TOO_LONG", "消息不能超过 2000 字");

  if (params.clientMsgId) {
    const existing = await prisma.message.findUnique({
      where: {
        conversationId_clientMsgId: {
          conversationId: params.conversationId,
          clientMsgId: params.clientMsgId,
        },
      },
    });
    if (existing) return { message: existing, idempotent: true };
  }

  const message = await prisma.$transaction(async (tx) => {
    const created = await tx.message.create({
      data: {
        conversationId: params.conversationId,
        senderId: params.senderId,
        senderRole: params.senderRole,
        content,
        clientMsgId: params.clientMsgId ?? null,
        attachments: attachments ? (attachments as unknown as Prisma.InputJsonValue) : undefined,
      },
    });
    await tx.conversation.update({
      where: { id: params.conversationId },
      data: { lastMessageAt: new Date() },
    });
    return created;
  });

  publishChatEvent(params.conversationId, {
    type: "message",
    conversationId: params.conversationId,
    message: {
      id: message.id,
      senderId: message.senderId,
      senderRole: message.senderRole,
      content: message.content,
      attachments: (message.attachments as ChatAttachment[] | null) ?? undefined,
      clientMsgId: message.clientMsgId,
      createdAt: message.createdAt.toISOString(),
    },
  });

  return { message, idempotent: false };
}
