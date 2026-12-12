import { handle, ok, searchParam } from "@core/api";
import { requireRole } from "@core/auth";
import { getSellerDashboard } from "@core/services/dashboard";

export const GET = handle(async (req) => {
  const user = await requireRole(["SELLER"]);
  const days = Number(searchParam(req, "days") ?? 14);
  return ok(await getSellerDashboard(user.id, Number.isFinite(days) ? days : 14));
});

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
