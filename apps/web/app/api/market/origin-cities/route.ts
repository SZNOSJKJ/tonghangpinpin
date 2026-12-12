import { prisma } from "@core/db";
import { handle, ok } from "@core/api";
import { requireRole } from "@core/auth";

export const GET = handle(async () => {
  const user = await requireRole(["SELLER"]);

  const rows = await prisma.shipment.findMany({
    where: {
      status: "PENDING_REVIEW",
      userId: { not: user.id },
      priceList: { status: "APPROVED" },
      channel: { active: true },
    },
    distinct: ["originCityId"],
    select: {
      originCityId: true,
      originCity: {
        select: { id: true, nameCn: true, shortName: true, province: true, active: true },
      },
    },
  });

  const cities = rows
    .map((row) => row.originCity)
    .filter((city) => city.active)
    .sort((a, b) => a.province.localeCompare(b.province, "zh-CN") || a.nameCn.localeCompare(b.nameCn, "zh-CN"))
    .map((city) => ({ id: city.id, nameCn: city.nameCn, shortName: city.shortName, province: city.province }));

  return ok(cities);
});

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
