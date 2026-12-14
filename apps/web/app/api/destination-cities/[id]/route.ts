import { z } from "zod";
import { prisma } from "@core/db";
import { handle, ok, parseJson, ApiError } from "@core/api";
import { requireRole } from "@core/auth";

const patchSchema = z.object({ active: z.boolean() });

export const PATCH = handle(async (req, context: { params: { id: string } }) => {
  await requireRole(["ADMIN"], { allowUnverified: true });
  const body = patchSchema.parse(await parseJson(req));

  const city = await prisma.destinationCity.findUnique({ where: { id: context.params.id } });
  if (!city) throw new ApiError(404, "CITY_NOT_FOUND", "城市不存在");

  const updated = await prisma.destinationCity.update({
    where: { id: city.id },
    data: { active: body.active },
  });
  return ok({ id: updated.id, name: updated.name, active: updated.active });
});

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
