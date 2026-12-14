import { prisma } from "@core/db";
import { handle, ok, ApiError } from "@core/api";
import { requireRole } from "@core/auth";

export const GET = handle(async (_req, { params }: { params: { id: string } }) => {
  const user = await requireRole(["SELLER", "ADMIN"]);
  const shipment = await prisma.shipment.findUnique({
    where: { id: params.id },
    include: {
      channel: { include: { forwarder: true, country: true } },
      receivingCity: true,
      originCity: true,
      warehouse: true,
      port: true,
      priceList: true,
      user: { select: { id: true, email: true, company: true } },
      matchParty: {
        include: {
          match: {
            include: {
              parties: { select: { userId: true, shipmentId: true, confirmedAt: true } },
              insurance: true,
            },
          },
        },
      },
    },
  });

  if (!shipment) throw new ApiError(404, "SHIPMENT_NOT_FOUND", "货件不存在");
  if (user.role === "SELLER" && shipment.userId !== user.id) {
    throw new ApiError(403, "FORBIDDEN", "无权查看他人货件详情");
  }

  return ok({
    id: shipment.id,
    productName: shipment.productName,
    pieces: shipment.pieces,
    grossWeightKg: shipment.grossWeightKg.toFixed(2),
    volumeWeightKg: shipment.volumeWeightKg.toFixed(2),
    chargeableKg: shipment.chargeableKg.toFixed(2),
    originalFreight: shipment.originalFreight.toFixed(2),
    declaredValue: shipment.declaredValue?.toFixed(2) ?? null,
    status: shipment.status,
    departDate: shipment.departDate?.toISOString() ?? null,
    deadline: shipment.deadline?.toISOString() ?? null,
    receivingCity: shipment.receivingCity
      ? { id: shipment.receivingCity.id, name: shipment.receivingCity.name }
      : null,
    destinationCity: shipment.destinationCity,
    originCity: shipment.originCity
      ? {
          id: shipment.originCity.id,
          nameCn: shipment.originCity.nameCn,
          province: shipment.originCity.province,
          code: shipment.originCity.code,
        }
      : null,
    warehouse: {
      id: shipment.warehouse.id,
      code: shipment.warehouse.code,
      name: shipment.warehouse.name,
    },
    port: {
      id: shipment.port.id,
      code: shipment.port.code,
      nameCn: shipment.port.nameCn,
      nameEn: shipment.port.nameEn,
    },
    country: { id: shipment.channel.country.id, nameCn: shipment.channel.country.nameCn },
    channel: {
      id: shipment.channel.id,
      name: shipment.channel.name,
      transitDays: shipment.channel.transitDays,
      divisor: shipment.channel.divisor.toFixed(2),
    },
    forwarder: { id: shipment.channel.forwarder.id, name: shipment.channel.forwarder.name },
    priceList: shipment.priceList
      ? {
          id: shipment.priceList.id,
          status: shipment.priceList.status,
          parseStatus: shipment.priceList.parseStatus,
          version: shipment.priceList.version,
          filePath: shipment.priceList.filePath,
        }
      : null,
    match: shipment.matchParty
      ? {
          id: shipment.matchParty.match.id,
          code: shipment.matchParty.match.code,
          status: shipment.matchParty.match.status,
          savings: shipment.matchParty.netSaving.toFixed(2),
          insuranceStatus: shipment.matchParty.match.insurance?.status ?? null,
        }
      : null,
    owner: user.role === "ADMIN" ? shipment.user : undefined,
  });
});

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
