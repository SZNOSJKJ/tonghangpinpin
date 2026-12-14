import { prisma } from "@core/db";
import { handle, ok, ApiError } from "@core/api";
import { requireRole } from "@core/auth";

export const DELETE = handle(async (_req, context: { params: { id: string } }) => {
  const user = await requireRole(["SELLER", "ADMIN"]);
  const channel = await prisma.channel.findUnique({
    where: { id: context.params.id },
    select: { id: true, submittedBy: true },
  });
  if (!channel) throw new ApiError(404, "CHANNEL_NOT_FOUND", "渠道不存在");
  // 卖家只能删除自己录入的渠道；管理员可删除任意渠道
  if (user.role === "SELLER" && channel.submittedBy !== user.id) {
    throw new ApiError(403, "CHANNEL_NOT_OWNED", "只能删除自己录入的渠道");
  }

  const shipments = await prisma.shipment.count({ where: { channelId: channel.id } });
  if (shipments > 0) {
    throw new ApiError(409, "CHANNEL_IN_USE", "该渠道下已有货件，不能删除");
  }

  await prisma.$transaction([
    // 价格表保留，仅解除与渠道的关联
    prisma.priceList.updateMany({ where: { channelId: channel.id }, data: { channelId: null } }),
    prisma.channel.delete({ where: { id: channel.id } }),
  ]);

  return ok({ id: channel.id });
});

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
