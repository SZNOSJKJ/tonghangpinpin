import { z } from "zod";
import { prisma } from "@core/db";
import { handle, ok, parseJson } from "@core/api";
import { requireRole } from "@core/auth";

const rowSchema = z.object({
  forwarder: z.string().trim().min(1),
  country: z.string().trim().min(1),
  channel: z.string().trim().min(2).max(60),
  divisor: z.coerce.number().min(1000).max(20000).default(6000),
  receivingCity: z.string().trim().optional(),
  destinationPort: z.string().trim().optional(),
});

const bodySchema = z.object({ rows: z.array(rowSchema).min(1).max(500) });

export const POST = handle(async (req) => {
  const user = await requireRole(["SELLER", "ADMIN"]);
  const { rows } = bodySchema.parse(await parseJson(req));

  const [forwarders, countries, cities, ports] = await Promise.all([
    prisma.forwarder.findMany({
      where: user.role === "SELLER" ? { submittedBy: user.id } : {},
      select: { id: true, name: true },
    }),
    prisma.country.findMany({ select: { id: true, nameCn: true, code: true } }),
    prisma.receivingCity.findMany({ where: { active: true }, select: { id: true, name: true } }),
    prisma.port.findMany({ where: { active: true }, select: { id: true, countryId: true, nameCn: true, code: true } }),
  ]);

  const forwarderByName = new Map(forwarders.map((item) => [item.name, item]));
  const countryByKey = new Map<string, { id: string }>();
  countries.forEach((country) => {
    countryByKey.set(country.nameCn, country);
    countryByKey.set(country.code.toUpperCase(), country);
  });
  // 城市匹配做归一化：去掉空白与行政区后缀，兼容「深圳」「深圳市」「广东省深圳市」等写法
  const normalizeCity = (value: string) =>
    value.replace(/\s+/g, "").replace(/(特别行政区|自治区|自治州|地区|市|省|县|区|盟)$/, "");
  const cityByKey = new Map<string, { id: string }>();
  const addCityKey = (key: string, city: { id: string }) => {
    const normalized = normalizeCity(key);
    if (normalized && !cityByKey.has(normalized)) cityByKey.set(normalized, city);
  };
  cities.forEach((city) => {
    addCityKey(city.name, city);
  });
  const portByKey = new Map<string, { id: string }>();
  ports.forEach((port) => {
    portByKey.set(`${port.countryId}:${port.nameCn.replace(/\s+/g, "")}`, port);
    portByKey.set(`${port.countryId}:${port.code.toUpperCase()}`, port);
  });

  const results: { row: number; status: "CREATED" | "SKIPPED" | "FAILED"; message?: string }[] = [];
  let created = 0;
  let skipped = 0;

  for (const [index, row] of rows.entries()) {
    const rowNo = index + 1;
    const forwarder = forwarderByName.get(row.forwarder);
    if (!forwarder) {
      results.push({ row: rowNo, status: "FAILED", message: "货代不存在或不属于当前账号" });
      continue;
    }
    const country = countryByKey.get(row.country) ?? countryByKey.get(row.country.toUpperCase());
    if (!country) {
      results.push({ row: rowNo, status: "FAILED", message: "国家不存在" });
      continue;
    }
    const city = row.receivingCity ? cityByKey.get(normalizeCity(row.receivingCity)) : undefined;
    // 城市库只覆盖地级市，县级市（如义乌）等匹配不到时仍导入，仅提示并留空该字段
    const warnings: string[] = [];
    if (row.receivingCity && !city) {
      warnings.push(`货代收货城市「${row.receivingCity}」未在后台城市库中，已留空`);
    }
    const portKey = row.destinationPort?.replace(/\s+/g, "") ?? "";
    const port = portKey
      ? (portByKey.get(`${country.id}:${portKey}`) ?? portByKey.get(`${country.id}:${portKey.toUpperCase()}`))
      : undefined;
    if (row.destinationPort && !port) {
      warnings.push(`目的地港口「${row.destinationPort}」未匹配目的国港口，已留空`);
    }
    const existed = await prisma.channel.findFirst({
      where: { forwarderId: forwarder.id, countryId: country.id, name: row.channel },
    });
    if (existed) {
      skipped += 1;
      results.push({ row: rowNo, status: "SKIPPED", message: "该货代下已存在同名渠道" });
      continue;
    }

    await prisma.channel.create({
      data: {
        forwarderId: forwarder.id,
        countryId: country.id,
        name: row.channel,
        divisor: row.divisor.toFixed(2),
        source: "BULK",
        submittedBy: user.id,
        receivingCityId: city?.id ?? null,
        destinationPortId: port?.id ?? null,
        // 卖家批量导入的渠道直接启用，便于筛选与发布时选用
        active: user.role === "SELLER",
      },
    });
    created += 1;
    results.push({ row: rowNo, status: "CREATED", message: warnings.length ? warnings.join("；") : undefined });
  }

  const failed = results.filter((item) => item.status === "FAILED").length;
  return ok({ created, skipped, failed, results });
});

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
