import { z } from "zod";
import { prisma } from "@core/db";
import { handle, ok, parseJson, ApiError } from "@core/api";
import { requireRole } from "@core/auth";

export const GET = handle(async (req) => {
  const user = await requireRole(["SELLER", "ADMIN"]);
  const all = new URL(req.url).searchParams.get("all") === "1" && user.role === "ADMIN";

  const cities = await prisma.destinationCity.findMany({
    where: all ? {} : { active: true },
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true, active: true },
  });
  return ok(cities);
});

const createSchema = z.object({ name: z.string().trim().min(2, "城市名称至少 2 个字").max(30) });

export const POST = handle(async (req) => {
  await requireRole(["ADMIN"], { allowUnverified: true });
  const body = createSchema.parse(await parseJson(req));

  const existed = await prisma.destinationCity.findUnique({ where: { name: body.name } });
  if (existed) throw new ApiError(409, "CITY_EXISTS", "该城市已存在");

  const city = await prisma.destinationCity.create({ data: { name: body.name } });
  return ok({ id: city.id, name: city.name, active: city.active }, { status: 201 });
});

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
