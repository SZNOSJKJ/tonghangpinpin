import { NextResponse } from "next/server";
import { prisma } from "@core/db";
import { handle, ok } from "@core/api";

export const GET = handle(async () => {
  let database = "up";
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch {
    database = "down";
  }

  const payload = {
    status: database === "up" ? "ok" : "degraded",
    database,
    time: new Date().toISOString(),
  };

  // 数据库不可用时返回 503，让负载均衡/监控能正确识别服务不健康，
  // 而不是用 HTTP 200 + 「degraded」骗过只看状态码的上游。
  if (database === "down") {
    return NextResponse.json(
      { ok: false, data: payload, error: { code: "DATABASE_DOWN", message: "数据库连接异常" } },
      { status: 503 },
    );
  }

  return ok(payload);
});

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
