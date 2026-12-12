import { handle, ok } from "@core/api";
import { requireRole } from "@core/auth";
import { assertConversationAccess } from "@core/chat/service";
import { publishChatEvent } from "@core/bus";

export const POST = handle(async (_req, { params }: { params: { id: string } }) => {
  const user = await requireRole(["SELLER", "CS", "ADMIN"]);
  await assertConversationAccess(user, params.id);

  publishChatEvent(params.id, {
    type: "typing",
    conversationId: params.id,
    userId: user.id,
    role: user.role,
    expiresAt: Date.now() + 5000,
  });

  return ok({ typing: true });
});

export const runtime = "nodejs";
