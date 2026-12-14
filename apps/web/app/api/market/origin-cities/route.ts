import { prisma } from "@core/db";
import { handle, ok } from "@core/api";
import { requireRole } from "@core/auth";

export const GET = handle(async () => {
  await requireRole(["SELLER"]);

  // 筛选用「货代收货城市」：读取后台维护的城市字典，卖家可按字典中的任意城市筛选货件
  const cities = await prisma.receivingCity.findMany({
    where: { active: true },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });

  return ok(cities);
});

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
