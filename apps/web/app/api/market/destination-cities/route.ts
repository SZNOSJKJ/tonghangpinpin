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
      channel: { active: true, country: { code: "US" } },
    },
    distinct: ["portId"],
    select: {
      portId: true,
      port: { select: { city: true } },
    },
  });

  const cities = Array.from(
    new Set(rows.map((row) => row.port.city).filter((city): city is string => Boolean(city))),
  ).sort((a, b) => a.localeCompare(b, "zh-CN"));

  return ok(cities);
});

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
