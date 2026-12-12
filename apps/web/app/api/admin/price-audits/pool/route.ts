import { handle, ok } from "@core/api";
import { requireRole } from "@core/auth";
import { getPriceAuditPool } from "@core/services/price-audits";

export const GET = handle(async () => {
  await requireRole(["ADMIN"]);
  return ok({ items: await getPriceAuditPool() });
});

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
