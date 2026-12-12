import { handle, ok } from "@core/api";
import { requireRole } from "@core/auth";
import { appealPenalty } from "@core/services/price-audits";

export const POST = handle(async (_req, { params }: { params: { id: string } }) => {
  const user = await requireRole(["SELLER"]);
  return ok(await appealPenalty(user.id, params.id));
});

export const runtime = "nodejs";
