import { prisma } from "@core/db";
import { handle, ok } from "@core/api";
import { requireRole } from "@core/auth";

export const GET = handle(async () => {
  const user = await requireRole(["SELLER", "ADMIN"]);

  const channels = await prisma.channel.findMany({
    // 只返回自己录入的渠道，供「我的货代」中查看与删除
    where: user.role === "SELLER" ? { submittedBy: user.id } : {},
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      forwarderId: true,
      divisor: true,
      active: true,
      createdAt: true,
      forwarder: { select: { name: true } },
      country: { select: { nameCn: true } },
      _count: { select: { shipments: true } },
    },
  });

  return ok(
    channels.map((channel) => ({
      id: channel.id,
      name: channel.name,
      forwarderId: channel.forwarderId,
      forwarderName: channel.forwarder.name,
      countryName: channel.country.nameCn,
      divisor: channel.divisor.toFixed(2),
      active: channel.active,
      shipments: channel._count.shipments,
      createdAt: channel.createdAt.toISOString(),
    })),
  );
});

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
