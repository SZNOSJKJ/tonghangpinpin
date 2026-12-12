import { handle, ok } from "@core/api";
import { requireRole } from "@core/auth";
import { confirmMatch } from "@core/services/matching";

export const POST = handle(async (_req, { params }: { params: { id: string } }) => {
  const user = await requireRole(["SELLER"]);
  const result = await confirmMatch({ userId: user.id, matchId: params.id });
  return ok(result);
});

export const runtime = "nodejs";
