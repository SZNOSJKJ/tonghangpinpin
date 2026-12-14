/**
 * 品名脱敏唯一出口。
 * 面向其他卖家的所有视图必须经过 toPublicShipment()，禁止直接序列化 Prisma 对象。
 */
export const PUBLIC_PRODUCT_NAME = "普通货物";

type DecimalLike = { toString(): string } | string | number;

export interface ShipmentLike {
  id: string;
  pieces: number;
  /** 长宽高仅为旧数据保留，新发布流程不再填报 */
  lengthCm?: DecimalLike | null;
  widthCm?: DecimalLike | null;
  heightCm?: DecimalLike | null;
  grossWeightKg: DecimalLike;
  volumeWeightKg: DecimalLike;
  chargeableKg: DecimalLike;
  departDate: Date | null;
  deadline: Date | null;
  status: string;
  originCityId: string | null;
  countryId: string;
  channelId: string;
  port?: { code: string; nameCn: string } | null;
  createdAt: Date;
}

export interface PublicShipment {
  id: string;
  productName: string;
  pieces: number;
  grossWeightKg: string;
  volumeWeightKg: string;
  chargeableKg: string;
  departDate: string | null;
  deadline: string | null;
  status: string;
  originCityId: string | null;
  countryId: string;
  channelId: string;
  portCode: string | null;
  portName: string | null;
  createdAt: string;
}

function dec(value: DecimalLike): string {
  return typeof value === "object" ? value.toString() : String(value);
}

/**
 * 白名单显式 pick：不 spread、不带 userId / productName / priceListId，
 * productName 恒为「普通货物」，不做首字保留或星号打码。
 */
export function toPublicShipment(shipment: ShipmentLike): PublicShipment {
  return {
    id: shipment.id,
    productName: PUBLIC_PRODUCT_NAME,
    pieces: shipment.pieces,
    grossWeightKg: dec(shipment.grossWeightKg),
    volumeWeightKg: dec(shipment.volumeWeightKg),
    chargeableKg: dec(shipment.chargeableKg),
    departDate: shipment.departDate ? shipment.departDate.toISOString() : null,
    deadline: shipment.deadline ? shipment.deadline.toISOString() : null,
    status: shipment.status,
    originCityId: shipment.originCityId,
    countryId: shipment.countryId,
    channelId: shipment.channelId,
    portCode: shipment.port?.code ?? null,
    portName: shipment.port?.nameCn ?? null,
    createdAt: shipment.createdAt.toISOString(),
  };
}

export interface PublicShipmentCard extends PublicShipment {
  channelName: string;
  channelTransitDays: string | null;
  forwarderId: string;
  forwarderName: string;
  countryName: string;
  receivingCityLabel: string;
  warehouseCode: string | null;
  cargoType: "BULKY" | "HEAVY";
  estimate?: {
    savingChargeKg: string;
    savingTotal: string;
    savingRate: string;
    /** 代理费（应付货代） */ payFreight?: string;
    /** 平台服务费 */ payPlatform?: string;
    /** 需要支付金额（代理费+平台服务费） */ paidTotal?: string;
  } | null;
}

interface ShipmentCardMeta {
  channelName: string;
  channelTransitDays: string | null;
  forwarderId: string;
  forwarderName: string;
  countryName: string;
  receivingCityLabel: string;
  warehouseCode?: string | null;
  cargoType: "BULKY" | "HEAVY";
  estimate?: {
    savingChargeKg: string;
    savingTotal: string;
    savingRate: string;
    payFreight?: string;
    payPlatform?: string;
    paidTotal?: string;
  } | null;
}

export function toPublicShipmentCard(
  shipment: ShipmentLike,
  meta: ShipmentCardMeta,
): PublicShipmentCard {
  return {
    ...toPublicShipment(shipment),
    channelName: meta.channelName,
    channelTransitDays: meta.channelTransitDays,
    forwarderId: meta.forwarderId,
    forwarderName: meta.forwarderName,
    countryName: meta.countryName,
    receivingCityLabel: meta.receivingCityLabel,
    warehouseCode: meta.warehouseCode ?? null,
    cargoType: meta.cargoType,
    estimate: meta.estimate ?? null,
  };
}
