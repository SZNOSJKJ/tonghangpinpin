import { handle, ok, searchParam } from "@core/api";
import { requireRole } from "@core/auth";
import { getPlatformDashboard } from "@core/services/dashboard";

export const GET = handle(async (req) => {
  await requireRole(["ADMIN"]);
  const days = Number(searchParam(req, "days") ?? 14);
  return ok(await getPlatformDashboard(Number.isFinite(days) ? days : 14));
});

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
