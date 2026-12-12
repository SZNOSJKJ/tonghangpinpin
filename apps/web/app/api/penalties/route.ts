import { handle, ok } from "@core/api";
import { requireRole } from "@core/auth";
import { listSellerPenalties } from "@core/services/price-audits";

export const GET = handle(async () => {
  const user = await requireRole(["SELLER"]);
  return ok({ items: await listSellerPenalties(user.id) });
});

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
