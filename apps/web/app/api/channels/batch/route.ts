import { z } from "zod";
import { prisma } from "@core/db";
import { handle, ok, parseJson } from "@core/api";
import { requireRole } from "@core/auth";

const rowSchema = z.object({
  forwarder: z.string().trim().min(1),
  country: z.string().trim().min(1),
  channel: z.string().trim().min(2).max(60),
  divisor: z.coerce.number().min(1000).max(20000).default(6000),
});

const bodySchema = z.object({ rows: z.array(rowSchema).min(1).max(500) });

export const POST = handle(async (req) => {
  const user = await requireRole(["SELLER", "ADMIN"]);
  const { rows } = bodySchema.parse(await parseJson(req));

  const [forwarders, countries] = await Promise.all([
    prisma.forwarder.findMany({
      where: user.role === "SELLER" ? { submittedBy: user.id } : {},
      select: { id: true, name: true },
    }),
    prisma.country.findMany({ select: { id: true, nameCn: true, code: true } }),
  ]);

  const forwarderByName = new Map(forwarders.map((item) => [item.name, item]));
  const countryByKey = new Map<string, { id: string }>();
  countries.forEach((country) => {
    countryByKey.set(country.nameCn, country);
    countryByKey.set(country.code.toUpperCase(), country);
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
        // 卖家批量导入的渠道直接启用，便于筛选与发布时选用
        active: user.role === "SELLER",
      },
    });
    created += 1;
    results.push({ row: rowNo, status: "CREATED" });
  }

  const failed = results.filter((item) => item.status === "FAILED").length;
  return ok({ created, skipped, failed, results });
});

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
