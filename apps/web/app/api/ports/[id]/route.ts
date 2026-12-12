import { z } from "zod";
import { prisma } from "@core/db";
import { handle, ok, parseJson, ApiError } from "@core/api";
import { requireRole } from "@core/auth";

const patchSchema = z.object({
  city: z.string().trim().max(40).nullable(),
});

export const PATCH = handle(async (req, { params }: { params: { id: string } }) => {
  await requireRole(["ADMIN"]);
  const body = patchSchema.parse(await parseJson(req));

  const exists = await prisma.port.findUnique({ where: { id: params.id } });
  if (!exists) throw new ApiError(404, "PORT_NOT_FOUND", "目的港不存在");

  const port = await prisma.port.update({
    where: { id: params.id },
    data: { city: body.city?.trim() || null },
    select: { id: true, city: true },
  });

  return ok(port);
});

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
