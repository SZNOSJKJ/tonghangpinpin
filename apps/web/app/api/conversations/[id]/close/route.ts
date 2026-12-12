import { prisma } from "@core/db";
import { handle, ok } from "@core/api";
import { requireRole } from "@core/auth";
import { assertConversationAccess } from "@core/chat/service";
import { closeConversation } from "@core/chat/assign";
import { publishChatEvent } from "@core/bus";

export const POST = handle(async (_req, { params }: { params: { id: string } }) => {
  const user = await requireRole(["SELLER", "CS", "ADMIN"]);
  await assertConversationAccess(user, params.id, { write: user.role !== "ADMIN" ? true : false });

  await closeConversation(params.id);

  const systemMessage = await prisma.message.create({
    data: {
      conversationId: params.id,
      senderId: "system",
      senderRole: "SYSTEM",
      content: user.role === "SELLER" ? "卖家已结束本次咨询" : "客服已结束本次会话",
    },
  });

  publishChatEvent(params.id, {
    type: "message",
    conversationId: params.id,
    message: {
      id: systemMessage.id,
      senderId: "system",
      senderRole: "SYSTEM",
      content: systemMessage.content,
      createdAt: systemMessage.createdAt.toISOString(),
    },
  });
  publishChatEvent(params.id, {
    type: "status",
    conversationId: params.id,
    status: "CLOSED",
    assignedCsId: null,
  });

  return ok({ conversationId: params.id, status: "CLOSED" });
});

export const runtime = "nodejs";
