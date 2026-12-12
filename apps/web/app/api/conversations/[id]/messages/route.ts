import { z } from "zod";
import { prisma } from "@core/db";
import { handle, ok, parseJson, searchParam, ApiError } from "@core/api";
import { requireRole } from "@core/auth";
import { appendMessage, assertConversationAccess, type ChatAttachment } from "@core/chat/service";

const attachmentSchema = z.object({
  ref: z.string().trim().min(1).max(500),
  name: z.string().trim().min(1).max(255),
  size: z.number().int().nonnegative(),
  contentType: z.string().max(100),
});

const schema = z.object({
  content: z.string().max(2000).default(""),
  clientMsgId: z.string().trim().max(64).optional(),
  attachments: z.array(attachmentSchema).max(5).optional(),
});

function serializeAttachments(value: unknown): ChatAttachment[] | null {
  if (!Array.isArray(value)) return null;
  return value as ChatAttachment[];
}

export const GET = handle(async (req, { params }: { params: { id: string } }) => {
  const user = await requireRole(["SELLER", "CS", "ADMIN"]);
  await assertConversationAccess(user, params.id);

  const before = searchParam(req, "before");
  const limit = Math.min(Number(searchParam(req, "limit") ?? 30) || 30, 100);

  const messages = await prisma.message.findMany({
    where: {
      conversationId: params.id,
      ...(before ? { createdAt: { lt: new Date(before) } } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: limit,
  });

  return ok(
    messages
      .reverse()
      .map((message) => ({
        id: message.id,
        senderId: message.senderId,
        senderRole: message.senderRole,
        content: message.content,
        attachments: serializeAttachments(message.attachments),
        clientMsgId: message.clientMsgId,
        readAt: message.readAt?.toISOString() ?? null,
        createdAt: message.createdAt.toISOString(),
        isMine: message.senderId === user.id,
      })),
  );
});

export const POST = handle(async (req, { params }: { params: { id: string } }) => {
  const user = await requireRole(["SELLER", "CS", "ADMIN"]);
  const body = schema.parse(await parseJson(req));

  await assertConversationAccess(user, params.id, { write: user.role !== "ADMIN" ? true : false });

  const conversation = await prisma.conversation.findUnique({ where: { id: params.id } });
  if (!conversation) throw new ApiError(404, "CONVERSATION_NOT_FOUND", "会话不存在");
  if (conversation.status === "CLOSED") {
    throw new ApiError(409, "CONVERSATION_CLOSED", "会话已结束，请重新发起咨询");
  }

  const senderRole = user.role === "SELLER" ? "SELLER" : "CS";
  const result = await appendMessage({
    conversationId: params.id,
    senderId: user.id,
    senderRole,
    content: body.content,
    clientMsgId: body.clientMsgId,
    attachments: body.attachments,
  });

  return ok(
    {
      id: result.message.id,
      content: result.message.content,
      attachments: serializeAttachments(result.message.attachments),
      senderRole: result.message.senderRole,
      senderId: result.message.senderId,
      createdAt: result.message.createdAt.toISOString(),
      clientMsgId: result.message.clientMsgId,
      idempotent: result.idempotent,
    },
    { status: result.idempotent ? 200 : 201 },
  );
});

export const runtime = "nodejs";
