import { prisma } from "../db";
import type { Prisma } from "@prisma/client";
import { calcChargeable, calcCombined, PricingValidationError, resolveUnitPrice } from "../pricing";
import { toPublicShipmentCard } from "../serializers/shipment";

export interface MarketSearchParams {
  userId: string;
  myShipmentId?: string | null;
  /** STANDARD 常规拼单；US_SAME_CITY 美国同城卡派拼单（按目的地城市匹配）；AMAZON_FAST 亚马逊快拼（同渠道同目的国同亚马逊仓库代码）；EXPRESS_FIRST_LEG 快递派送头程拼单（不可选代理，同渠道同目的国） */
  marketType?: "STANDARD" | "US_SAME_CITY" | "AMAZON_FAST" | "EXPRESS_FIRST_LEG" | null;
  countryId?: string | null;
  originCityId?: string | null;
  /** 货代收货城市（后台维护字典），按货件所属渠道的收货城市过滤 */
  receivingCityId?: string | null;
  forwarderId?: string | null;
  channelId?: string | null;
  warehouseId?: string | null;
  portId?: string | null;
  city?: string | null;
  deadlineWithinDays?: number | null;
  departFrom?: Date | null;
  departTo?: Date | null;
  /** 需支付金额上限（元）：仅对已计算出 estimate.paidTotal 的候选生效；EXPRESS_FIRST_LEG 模式使用 */
  maxPaidTotal?: number | null;
  q?: string | null;
  page?: number;
  pageSize?: number;
}

const shipmentInclude = {
  channel: { include: { forwarder: true, country: true } },
  originCity: true,
  port: true,
  warehouse: true,
} as const;

export async function searchMarket(params: MarketSearchParams) {
  const page = Math.max(params.page ?? 1, 1);
  const pageSize = Math.min(Math.max(params.pageSize ?? 12, 1), 50);

  const myShipment = params.myShipmentId
    ? await prisma.shipment.findUnique({
        where: { id: params.myShipmentId },
        include: { channel: { include: { country: true } }, port: true },
      })
    : null;

  const keyword = params.q?.trim() ?? "";
  const now = new Date();
  const usSameCity = params.marketType === "US_SAME_CITY";
  const amazonFast = params.marketType === "AMAZON_FAST";
  const expressFirstLeg = params.marketType === "EXPRESS_FIRST_LEG";

  const channelWhere: Prisma.ChannelWhereInput = { active: true };
  if (params.forwarderId) channelWhere.forwarderId = params.forwarderId;
  if (params.receivingCityId) channelWhere.receivingCityId = params.receivingCityId;
  if (usSameCity) channelWhere.country = { code: "US" };

  const candidates = await prisma.shipment.findMany({
    where: {
      status: "PENDING_REVIEW",
      userId: { not: params.userId },
      priceList: { status: "APPROVED" },
      channel: channelWhere,
      ...(params.countryId ? { countryId: params.countryId } : {}),
      ...(params.originCityId ? { originCityId: params.originCityId } : {}),
      ...(params.channelId ? { channelId: params.channelId } : {}),
      ...(params.warehouseId ? { warehouseId: params.warehouseId } : {}),
      ...(params.portId ? { portId: params.portId } : {}),
      // 目的地城市：兼容中文城市名与港口英文名（后台字典按英文维护）
      ...(params.city
        ? { port: { OR: [{ city: params.city }, { nameEn: { equals: params.city, mode: "insensitive" } }] } }
        : {}),
      ...(params.departFrom ? { departDate: { gte: params.departFrom } } : {}),
      ...(params.departTo ? { departDate: { lte: params.departTo } } : {}),
      ...(params.deadlineWithinDays
        ? {
            deadline: {
              gte: now,
              lte: new Date(now.getTime() + params.deadlineWithinDays * 86_400_000),
            },
          }
        : {}),
      ...(keyword
        ? {
            OR: [
              { channel: { name: { contains: keyword } } },
              { channel: { forwarder: { name: { contains: keyword } } } },
              { originCity: { nameCn: { contains: keyword } } },
              { channel: { country: { nameCn: { contains: keyword } } } },
            ],
          }
        : {}),
    },
    include: shipmentInclude,
    orderBy: { departDate: "asc" },
    take: 300,
  });

  const items = candidates.map((target) => {
    const meta = {
      channelName: target.channel.name,
      channelTransitDays: target.channel.transitDays,
      forwarderId: target.channel.forwarderId,
      forwarderName: target.channel.forwarder.name,
      countryName: target.channel.country.nameCn,
      originCityLabel: `${target.originCity.province} · ${target.originCity.nameCn}`,
      warehouseCode: target.warehouse.code,
      cargoType:
        (Number(target.volumeWeightKg) > Number(target.grossWeightKg) ? "BULKY" : "HEAVY") as
          | "BULKY"
          | "HEAVY",
      estimate: null as null | {
        savingChargeKg: string;
        savingTotal: string;
        savingRate: string;
        payFreight?: string;
        payPlatform?: string;
        paidTotal?: string;
      },
      laneMatched: false,
      estimateReason: null as string | null,
    };

    if (!myShipment) return { ...meta, shipment: target };

    const sameLane = usSameCity
      ? myShipment.channel.forwarderId === target.channel.forwarderId &&
        myShipment.channelId === target.channelId &&
        myShipment.countryId === target.countryId &&
        myShipment.originCityId === target.originCityId &&
        myShipment.channel.country.code === "US" &&
        Boolean(myShipment.port.city) &&
        myShipment.port.city === target.port.city
      : amazonFast
        ? myShipment.channelId === target.channelId &&
          myShipment.countryId === target.countryId &&
          myShipment.warehouseId === target.warehouseId
        : expressFirstLeg
          ? myShipment.channelId === target.channelId &&
            myShipment.countryId === target.countryId
          : myShipment.channelId === target.channelId &&
            myShipment.countryId === target.countryId &&
            myShipment.originCityId === target.originCityId &&
            myShipment.portId === target.portId;

    if (!sameLane) {
      meta.estimateReason = usSameCity
        ? "仅同货代、同渠道、同起运城市、同目的地城市可拼单"
        : amazonFast
          ? "仅同渠道、同目的国、同亚马逊仓库代码可拼单"
          : expressFirstLeg
            ? "仅同渠道、同目的国可拼单"
            : "仅同渠道、同目的国、同起运城市、同目的港可拼单";
      return { ...meta, shipment: target };
    }

    meta.laneMatched = true;

    try {
      const divisor = myShipment.channel.divisor;
      const mine = calcChargeable({
        pieces: myShipment.pieces,
        lengthCm: myShipment.lengthCm,
        widthCm: myShipment.widthCm,
        heightCm: myShipment.heightCm,
        grossWeightKg: myShipment.grossWeightKg,
        divisor,
      });
      const theirs = calcChargeable({
        pieces: target.pieces,
        lengthCm: target.lengthCm,
        widthCm: target.widthCm,
        heightCm: target.heightCm,
        grossWeightKg: target.grossWeightKg,
        divisor,
      });
      const combined = Math.max(
        mine.grossWeightKg.plus(theirs.grossWeightKg).toNumber(),
        mine.volumeWeightKg.plus(theirs.volumeWeightKg).toNumber(),
      );
      const unitPrice = resolveUnitPrice(myShipment.channel.priceTiers, combined);
      if (!unitPrice) {
        meta.estimateReason = "该渠道缺少当前合并重量档位单价";
        return { ...meta, shipment: target };
      }
      const result = calcCombined(
        [
          {
            pieces: myShipment.pieces,
            lengthCm: myShipment.lengthCm,
            widthCm: myShipment.widthCm,
            heightCm: myShipment.heightCm,
            grossWeightKg: myShipment.grossWeightKg,
            originalFreight: myShipment.originalFreight,
            divisor,
          },
          {
            pieces: target.pieces,
            lengthCm: target.lengthCm,
            widthCm: target.widthCm,
            heightCm: target.heightCm,
            grossWeightKg: target.grossWeightKg,
            originalFreight: target.originalFreight,
            divisor,
          },
        ],
        { divisor, unitPrice },
      );
      const base = Number(myShipment.originalFreight) + Number(target.originalFreight);
      const mineParty = result.parties[0];
      meta.estimate = {
        savingChargeKg: result.savingChargeKg.toFixed(2),
        savingTotal: result.savingTotal.toFixed(2),
        savingRate: base > 0 ? ((Number(result.savingTotal) / base) * 100).toFixed(2) : "0.00",
        payFreight: mineParty.payFreight.toFixed(2),
        payPlatform: mineParty.payPlatform.toFixed(2),
        paidTotal: mineParty.paidTotal.toFixed(2),
      };
    } catch (error) {
      if (error instanceof PricingValidationError) {
        meta.estimateReason =
          error.code === "NO_SAVING_COMBINATION" ? "此组合无运费节约" : error.message;
        meta.laneMatched = error.code !== "NO_SAVING_COMBINATION";
      } else {
        throw error;
      }
    }

    return { ...meta, shipment: target };
  });

  items.sort((a, b) => {
    const aSaving = a.estimate ? Number(a.estimate.savingTotal) : -1;
    const bSaving = b.estimate ? Number(b.estimate.savingTotal) : -1;
    if (aSaving !== bSaving) return bSaving - aSaving;
    return a.shipment.departDate.getTime() - b.shipment.departDate.getTime();
  });

  const visibleItems =
    params.maxPaidTotal != null
      ? items.filter(
          (item) =>
            item.estimate?.paidTotal == null || Number(item.estimate.paidTotal) <= params.maxPaidTotal!,
        )
      : items;

  const total = visibleItems.length;
  const paged = visibleItems.slice((page - 1) * pageSize, page * pageSize);

  return {
    total,
    page,
    pageSize,
    items: paged.map((item) => ({
      ...toPublicShipmentCard(item.shipment, {
        channelName: item.channelName,
        channelTransitDays: item.channelTransitDays,
        forwarderId: item.forwarderId,
        forwarderName: item.forwarderName,
        countryName: item.countryName,
        originCityLabel: item.originCityLabel,
        warehouseCode: item.warehouseCode,
        cargoType: item.cargoType,
        estimate: item.estimate,
      }),
      laneMatched: item.laneMatched,
      estimateReason: item.estimateReason,
    })),
  };
}
