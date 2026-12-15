import { handle, ok, parseJson } from "@core/api";
import { requireRole } from "@core/auth";
import { pushShipmentMarkets, pushShipmentMarketsSchema } from "@core/services/shipments";

export const POST = handle(async (req, { params }: { params: { id: string } }) => {
  const user = await requireRole(["SELLER"]);
  const body = pushShipmentMarketsSchema.parse(await parseJson(req));
  const updated = await pushShipmentMarkets(user.id, params.id, body.markets);

  return ok({ id: updated.id, markets: updated.markets });
});
