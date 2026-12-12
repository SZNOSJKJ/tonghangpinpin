import { prisma } from "@core/db";
import { handle, ok } from "@core/api";
import { requireRole } from "@core/auth";
import { assertConversationAccess } from "@core/chat/service";

export const POST = handle(async (_req, { params }: { params: { id: string } }) => {
  const user = await requireRole(["SELLER", "CS", "ADMIN"]);
  await assertConversationAccess(user, params.id);

  const marked = await prisma.message.updateMany({
    where: {
      conversationId: params.id,
      senderRole: user.role === "SELLER" ? { not: "SELLER" } : { not: "CS" },
      readAt: null,
    },
    data: { readAt: new Date() },
  });

  return ok({ conversationId: params.id, read: marked.count });
});

export const runtime = "nodejs";
