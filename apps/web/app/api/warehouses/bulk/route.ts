import { z } from "zod";
import { prisma } from "@core/db";
import { handle, ok, parseJson } from "@core/api";
import { requireRole } from "@core/auth";

const schema = z.object({
  codes: z.array(z.string().trim().min(1)).min(1, "请至少填写一个仓库代码").max(500, "单次最多 500 个"),
});

const CODE_PATTERN = /^[A-Z0-9-]+$/;

export const POST = handle(async (req) => {
  await requireRole(["ADMIN"]);
  const body = schema.parse(await parseJson(req));

  const codes = Array.from(new Set(body.codes.map((code) => code.trim().toUpperCase()).filter(Boolean)));
  // 格式不符的代码单独返回，不影响其余合法代码入库
  const invalid = codes.filter((code) => code.length < 2 || code.length > 40 || !CODE_PATTERN.test(code));
  const validCodes = codes.filter((code) => !invalid.includes(code));

  const existing = await prisma.warehouse.findMany({
    where: { code: { in: validCodes } },
    select: { code: true },
  });
  const existingCodes = new Set(existing.map((item) => item.code));
  const toCreate = validCodes.filter((code) => !existingCodes.has(code));

  if (toCreate.length > 0) {
    await prisma.warehouse.createMany({
      data: toCreate.map((code) => ({ code, name: code })),
    });
  }

  return ok(
    { created: toCreate.length, skipped: Array.from(existingCodes), invalid },
    { status: 201 },
  );
});

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
