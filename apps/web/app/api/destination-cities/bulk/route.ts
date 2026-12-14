import { z } from "zod";
import { prisma } from "@core/db";
import { handle, ok, parseJson } from "@core/api";
import { requireRole } from "@core/auth";

const schema = z.object({
  names: z.array(z.string().trim().min(1)).min(1, "请至少填写一个城市名称").max(500, "单次最多 500 个"),
});

// 美国城市统一使用英文：允许英文字母、空格、点、撇号与短横线
const NAME_PATTERN = /^[A-Za-z][A-Za-z .'-]{1,39}$/;

export const POST = handle(async (req) => {
  await requireRole(["ADMIN"], { allowUnverified: true });
  const body = schema.parse(await parseJson(req));

  const seen = new Set<string>();
  const names: string[] = [];
  const invalid: string[] = [];
  for (const raw of body.names) {
    const name = raw.trim().replace(/\s+/g, " ");
    if (!name) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    if (!NAME_PATTERN.test(name)) {
      invalid.push(name);
      continue;
    }
    names.push(name);
  }

  const existing = await prisma.destinationCity.findMany({ select: { name: true } });
  const existingKeys = new Set(existing.map((item) => item.name.toLowerCase()));
  const skipped = names.filter((name) => existingKeys.has(name.toLowerCase()));
  const toCreate = names.filter((name) => !existingKeys.has(name.toLowerCase()));

  if (toCreate.length > 0) {
    await prisma.destinationCity.createMany({
      data: toCreate.map((name) => ({ name })),
    });
  }

  return ok({ created: toCreate.length, skipped, invalid }, { status: 201 });
});

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
