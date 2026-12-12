import { prisma } from "@core/db";
import { handle, ok } from "@core/api";

export const GET = handle(async () => {
  const countries = await prisma.country.findMany({
    where: { active: true },
    orderBy: { nameCn: "asc" },
    select: { id: true, code: true, nameCn: true, nameEn: true },
  });
  return ok(countries);
});

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
