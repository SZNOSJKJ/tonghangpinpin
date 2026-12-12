import { handle, ok } from "@core/api";
import { assertCronAuthorized } from "@core/cron";
import { lockOverdueArrivals } from "@core/services/arrival";

/**
 * 到港锁仓定时任务：到港超 48 小时未提货 → lockedForPickup=true + 客服工单。
 * 由系统 cron 调用（x-cron-secret）。
 */
export const POST = handle(async (req) => {
  assertCronAuthorized(req);

  const result = await lockOverdueArrivals();
  return ok(result);
});

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
