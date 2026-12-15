import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "../db";
import { ApiError } from "../api";
import { calcChargeable, resolveUnitPrice } from "../pricing";
import { matchSensitiveGoods, SENSITIVE_DENIED_MESSAGE } from "../sensitive";
import { writeAudit } from "../audit";
import { toPublicShipment } from "../serializers/shipment";

export const createShipmentSchema = z.object({
  /** 代理（货代）：仅用于校验与渠道归属一致，取自卖家自有货代 */
  forwarderId: z.string().min(1).optional(),
  channelId: z.string().min(1, "请选择渠道"),
  receivingCityId: z.string().min(1, "请选择货代收货城市"),
  warehouseId: z.string().min(1, "请选择仓库代码"),
  portId: z.string().min(1, "请选择目的地港口"),
  /** 目的地城市：后台字典 DestinationCity 名称，选填 */
  destinationCity: z.string().trim().max(60).optional(),
  productName: z.string().trim().min(2, "品名至少 2 个字符").max(120),
  pieces: z.coerce.number().int().min(1).max(999),
  grossWeightKg: z.coerce.number().positive().max(100000),
  volumeWeightKg: z.coerce.number().positive().max(100000),
  originalFreight: z.coerce.number().positive().max(10_000_000),
  declaredValue: z.coerce.number().positive().max(100_000_000).optional(),
  /** 离截单时间（天）：提交时换算为截止时间 */
  deadlineDays: z.coerce.number().int().min(1, "离截单时间至少 1 天").max(365),
  /** 价格表：不传时自动取该渠道最新一张已过审价格表 */
  priceListId: z.string().min(1).optional(),
  termsAccepted: z.boolean().optional(),
});

export const TERMS_VERSION = "v1.0";
export const TERMS_ERROR_CODE = "TERMS_NOT_ACCEPTED";
export const TERMS_AUDIT_ACTION = "SHIPMENT_TERMS_ACCEPTED";

export type CreateShipmentInput = z.infer<typeof createShipmentSchema>;

/**
 * 首次发布免责声明的纯决策函数（零依赖，便于单测）。
 * @param priorShipmentCount 卖家历史货件数
 * @param termsAccepted      前端是否勾选（首次发布必填；非首次忽略）
 */
export function resolveTermsAcceptance(
  priorShipmentCount: number,
  termsAccepted: boolean | undefined,
): {
  firstPublish: boolean;
  shouldRequireCheck: boolean;
  shouldPersist: boolean;
} {
  const firstPublish = priorShipmentCount === 0;
  if (!firstPublish) {
    return { firstPublish: false, shouldRequireCheck: false, shouldPersist: false };
  }
  const accepted = termsAccepted === true;
  return {
    firstPublish: true,
    shouldRequireCheck: !accepted,
    shouldPersist: accepted,
  };
}

export async function createShipment(userId: string, input: CreateShipmentInput) {
  const [receivingCity, channel, sensitiveGoods, port, warehouse] = await Promise.all([
    prisma.receivingCity.findUnique({ where: { id: input.receivingCityId } }),
    prisma.channel.findUnique({ where: { id: input.channelId } }),
    prisma.sensitiveGoods.findMany({ where: { active: true } }),
    prisma.port.findUnique({ where: { id: input.portId } }),
    prisma.warehouse.findUnique({ where: { id: input.warehouseId } }),
  ]);

  if (!receivingCity || !receivingCity.active) {
    throw new ApiError(422, "RECEIVING_CITY_INACTIVE", "货代收货城市不存在或已停用");
  }
  if (!channel || !channel.active) {
    throw new ApiError(422, "CHANNEL_INACTIVE", "渠道不存在或已下线");
  }
  if (input.forwarderId && channel.forwarderId !== input.forwarderId) {
    throw new ApiError(422, "FORWARDER_CHANNEL_MISMATCH", "所选代理与渠道不一致，请重新选择");
  }
  if (!port || !port.active) {
    throw new ApiError(422, "PORT_INACTIVE", "目的地港口不存在或已停用");
  }
  if (port.countryId !== channel.countryId) {
    throw new ApiError(422, "PORT_COUNTRY_MISMATCH", "目的地港口与渠道目的国不一致");
  }
  if (!warehouse || !warehouse.active) {
    throw new ApiError(422, "WAREHOUSE_INACTIVE", "仓库代码不存在或已停用，请联系客服");
  }
  if (input.destinationCity) {
    const destinationCity = await prisma.destinationCity.findUnique({ where: { name: input.destinationCity } });
    if (!destinationCity || !destinationCity.active) {
      throw new ApiError(422, "DESTINATION_CITY_INVALID", "目的地城市不在平台字典中，请重新选择");
    }
  }
  // 价格表只作记录，不阻断发布：价格表按代理上传，优先取该代理最新一张已过审价格表，没有则取最新一张
  const priceList = input.priceListId
    ? await prisma.priceList.findUnique({ where: { id: input.priceListId } })
    : (await prisma.priceList.findFirst({
        where: { forwarderId: channel.forwarderId, status: "APPROVED" },
        orderBy: { createdAt: "desc" },
      })) ??
      (await prisma.priceList.findFirst({
        where: { forwarderId: channel.forwarderId },
        orderBy: { createdAt: "desc" },
      }));
  // 只有指定了历史遗留的「渠道价格表」时才需要校验渠道一致性
  if (input.priceListId && priceList?.channelId && priceList.channelId !== channel.id) {
    throw new ApiError(422, "PRICE_LIST_MISMATCH", "价格表与所选渠道不匹配");
  }
  if (priceList && input.priceListId && priceList.status === "REJECTED") {
    throw new ApiError(422, "PRICE_LIST_REJECTED", "该价格表已被驳回，无法用于发布");
  }
  if (input.pieces > 1 && input.grossWeightKg / input.pieces > 1000) {
    throw new ApiError(422, "INVALID_PIECES", "件重超过 1000kg，请核对件数");
  }

  const hit = matchSensitiveGoods({ productName: input.productName }, sensitiveGoods);
  if (hit) {
    // 仅记录命中类目与清单条目，审计日志禁止写品名原文
    await writeAudit({
      actorId: userId,
      actorRole: "SELLER",
      action: "SENSITIVE_GOODS_BLOCKED",
      targetType: "SensitiveGoods",
      targetId: hit.id,
      detail: { category: hit.category },
    });
    throw new ApiError(422, "SENSITIVE_GOODS_DENIED", SENSITIVE_DENIED_MESSAGE, {
      matchedCategory: hit.category,
    });
  }

  // 离截单时间按天数换算为截止时间
  const deadline = new Date(Date.now() + input.deadlineDays * 86_400_000);

  // 首次发布必须确认免责声明，并留存确认人与时间
  const priorShipments = await prisma.shipment.count({ where: { userId } });
  const { firstPublish, shouldRequireCheck, shouldPersist } = resolveTermsAcceptance(
    priorShipments,
    input.termsAccepted,
  );
  if (shouldRequireCheck) {
    throw new ApiError(422, TERMS_ERROR_CODE, "首次发布需确认发布免责声明");
  }

  const chargeable = calcChargeable({
    pieces: input.pieces,
    grossWeightKg: input.grossWeightKg,
    volumeWeightKg: input.volumeWeightKg,
    divisor: channel.divisor,
  });

  // 单价仅用于页面参考金额：渠道缺档位时不影响发布，参考值置空
  const unitPrice = resolveUnitPrice(channel.priceTiers, chargeable.chargeableKg);

  // 原发货成本以卖家填报为准；系统参考值仅用于页面提示，不覆盖填报值
  const referenceFreight = unitPrice ? chargeable.chargeableKg.times(unitPrice).toDecimalPlaces(2) : null;
  const originalFreight = new Prisma.Decimal(input.originalFreight.toFixed(2));

  const shipment = await prisma.shipment.create({
    data: {
      userId,
      channelId: channel.id,
      countryId: channel.countryId,
      receivingCityId: receivingCity.id,
      destinationCity: input.destinationCity ?? null,
      warehouseId: warehouse.id,
      portId: port.id,
      productName: input.productName,
      pieces: input.pieces,
      grossWeightKg: input.grossWeightKg.toFixed(2),
      volumeWeightKg: chargeable.volumeWeightKg.toFixed(2),
      chargeableKg: chargeable.chargeableKg.toFixed(2),
      originalFreight: originalFreight.toFixed(2),
      declaredValue: input.declaredValue ? input.declaredValue.toFixed(2) : null,
      priceListId: priceList?.id ?? null,
      departDate: null,
      deadline,
      status: "PENDING_REVIEW",
      termsVersion: shouldPersist ? TERMS_VERSION : null,
      termsAcceptedAt: shouldPersist ? new Date() : null,
    },
  });

  await writeAudit({
    actorId: userId,
    actorRole: "SELLER",
    action: "SHIPMENT_CREATED",
    targetType: "Shipment",
    targetId: shipment.id,
    detail: {
      channelId: channel.id,
      warehouseCode: warehouse.code,
      chargeableKg: shipment.chargeableKg.toString(),
      originalFreight: shipment.originalFreight.toString(),
      sensitiveCheck: "PASSED",
    },
  });

  if (shouldPersist) {
    await writeAudit({
      actorId: userId,
      actorRole: "SELLER",
      action: TERMS_AUDIT_ACTION,
      targetType: "Shipment",
      targetId: shipment.id,
      detail: { version: TERMS_VERSION, acceptedAt: shipment.termsAcceptedAt?.toISOString() ?? null },
    });
  }

  return {
    shipment,
    publicView: toPublicShipment(shipment),
    unitPrice,
    referenceFreight,
    cargoType: chargeable.cargoType,
  };
}

export const MARKET_TYPES = ["STANDARD", "US_SAME_CITY", "AMAZON_FAST", "EXPRESS_FIRST_LEG"] as const;

export const pushShipmentMarketsSchema = z.object({
  /** 推送的拼单广场类目；传空数组表示取消推送（恢复全部类目可见） */
  markets: z.array(z.enum(MARKET_TYPES)).max(MARKET_TYPES.length),
});

/** 把货件一键推送到指定拼单类目（可多选）；传空数组则恢复「全部类目可见」 */
export async function pushShipmentMarkets(
  userId: string,
  shipmentId: string,
  markets: (typeof MARKET_TYPES)[number][],
) {
  const shipment = await prisma.shipment.findUnique({
    where: { id: shipmentId },
    select: { userId: true, status: true },
  });
  if (!shipment) throw new ApiError(404, "SHIPMENT_NOT_FOUND", "货件不存在");
  if (shipment.userId !== userId) throw new ApiError(403, "FORBIDDEN", "只能推送自己的货件");
  if (shipment.status !== "PENDING_REVIEW" && shipment.status !== "DRAFT") {
    throw new ApiError(409, "SHIPMENT_NOT_PUSHABLE", "只有待拼单的货件可以推送到拼单广场");
  }

  const updated = await prisma.shipment.update({
    where: { id: shipmentId },
    data: { markets },
    select: { id: true, markets: true },
  });

  await writeAudit({
    actorId: userId,
    actorRole: "SELLER",
    action: "SHIPMENT_MARKET_PUSHED",
    targetType: "Shipment",
    targetId: shipmentId,
    detail: { markets },
  });

  return updated;
}
