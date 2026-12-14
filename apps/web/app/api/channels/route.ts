import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@core/db";
import { handle, ok, parseJson, ApiError } from "@core/api";
import { requireRole, requireUser } from "@core/auth";

export const GET = handle(async (req) => {
  // mine=1：只返回当前用户自己录入的渠道（自建渠道或自己上传价格表对应的渠道）
  const mine = new URL(req.url).searchParams.get("mine") === "1";
  const user = mine ? await requireUser() : null;
  const channels = await prisma.channel.findMany({
    where: user
      ? {
          active: true,
          // 自己录入的渠道、自己上传价格表的渠道，以及自己货代名下的渠道
          OR: [
            { submittedBy: user.id },
            { priceLists: { some: { uploadedBy: user.id } } },
            { forwarder: { submittedBy: user.id } },
          ],
        }
      : { active: true },
    orderBy: [{ country: { nameCn: "asc" } }, { name: "asc" }],
    include: {
      country: { select: { id: true, nameCn: true, code: true } },
      forwarder: { select: { id: true, name: true } },
    },
  });

  return ok(
    channels.map((channel) => ({
      id: channel.id,
      name: channel.name,
      forwarderId: channel.forwarderId,
      forwarderName: channel.forwarder.name,
      countryId: channel.countryId,
      countryName: channel.country.nameCn,
      countryCode: channel.country.code,
      divisor: channel.divisor.toFixed(2),
      transitDays: channel.transitDays,
      weightBands: Array.isArray(channel.priceTiers)
        ? (channel.priceTiers as { minKg?: number; maxKg?: number | null }[]).map((tier) => ({
            minKg: tier.minKg ?? 0,
            maxKg: tier.maxKg ?? null,
          }))
        : [],
    })),
  );
});

const createSchema = z.object({
  forwarderId: z.string().min(1),
  countryId: z.string().min(1),
  name: z.string().trim().min(2).max(60),
  divisor: z.coerce.number().min(1000).max(20000),
  transitDays: z.string().trim().max(30).optional(),
  receivingCityId: z.string().min(1).optional(),
  destinationPortId: z.string().min(1).optional(),
  // 卖家自建渠道可暂不填价格档位，发布前上传价格表后由系统补齐
  priceTiers: z
    .array(
      z.object({
        minKg: z.coerce.number().min(0),
        maxKg: z.coerce.number().positive().nullable().optional(),
        unitPrice: z.coerce.number().positive(),
      }),
    )
    .min(1)
    .optional(),
});

export const POST = handle(async (req) => {
  const user = await requireRole(["ADMIN", "SELLER"]);
  const body = createSchema.parse(await parseJson(req));

  const [forwarder, country] = await Promise.all([
    prisma.forwarder.findUnique({ where: { id: body.forwarderId } }),
    prisma.country.findUnique({ where: { id: body.countryId } }),
  ]);
  if (!forwarder) throw new ApiError(404, "FORWARDER_NOT_FOUND", "货代不存在");
  if (!country) throw new ApiError(404, "COUNTRY_NOT_FOUND", "目的国不存在");

  if (body.receivingCityId) {
    const city = await prisma.receivingCity.findUnique({ where: { id: body.receivingCityId } });
    if (!city) throw new ApiError(404, "CITY_NOT_FOUND", "货代收货城市不存在");
  }
  if (body.destinationPortId) {
    const port = await prisma.port.findUnique({ where: { id: body.destinationPortId } });
    if (!port) throw new ApiError(404, "PORT_NOT_FOUND", "目的地港口不存在");
    if (port.countryId !== body.countryId) {
      throw new ApiError(422, "PORT_COUNTRY_MISMATCH", "目的地港口与目的国不匹配");
    }
  }

  const isSeller = user.role === "SELLER";
  if (isSeller) {
    // 卖家只能给自己提交的货代录入渠道
    if (forwarder.submittedBy !== user.id) {
      throw new ApiError(403, "FORWARDER_NOT_OWNED", "只能为自己提交的货代录入渠道");
    }
  } else if (forwarder.status !== "APPROVED") {
    throw new ApiError(422, "FORWARDER_NOT_APPROVED", "货代未过审，不能创建渠道");
  }

  const existed = await prisma.channel.findFirst({
    where: { forwarderId: body.forwarderId, countryId: body.countryId, name: body.name },
  });
  if (existed) throw new ApiError(409, "CHANNEL_EXISTS", "该货代下已存在同名渠道");

  const channel = await prisma.channel.create({
    data: {
      forwarderId: body.forwarderId,
      countryId: body.countryId,
      name: body.name,
      divisor: body.divisor.toFixed(2),
      transitDays: body.transitDays ?? null,
      source: "MANUAL",
      submittedBy: user.id,
      receivingCityId: body.receivingCityId ?? null,
      destinationPortId: body.destinationPortId ?? null,
      ...(body.priceTiers ? { priceTiers: body.priceTiers as unknown as Prisma.InputJsonValue } : {}),
      // 卖家自建渠道直接启用，便于在拼单广场与发布货件中选用；平台渠道仍由管理员审核后启用
      active: isSeller,
    },
  });

  return ok(channel, { status: 201 });
});

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
