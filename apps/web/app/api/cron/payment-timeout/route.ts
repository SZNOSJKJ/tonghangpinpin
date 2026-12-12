import { handle, ok } from "@core/api";
import { assertCronAuthorized } from "@core/cron";
import { failOverdueMatchPayments } from "@core/services/payment-timeout";

/**
 * 支付超时定时任务：拼单成立后 1 小时内未支付 → 拼单失败并释放货件。
 * 由系统 cron 调用（x-cron-secret）。
 */
export const POST = handle(async (req) => {
  assertCronAuthorized(req);

  const result = await failOverdueMatchPayments();
  return ok(result);
});

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
