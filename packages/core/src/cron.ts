import { timingSafeEqual } from "node:crypto";
import { ApiError } from "./api";

/** 本地开发未配置密钥时使用的演示值，仅非生产环境生效 */
const DEMO_CRON_SECRET = "tracking-demo-secret";

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

/**
 * 校验系统 cron 调用的 x-cron-secret。
 * - 已配置 TRACKING_CRON_SECRET：必须匹配，比较使用常量时间；
 * - 未配置：生产环境一律拒绝（fail-closed），仅非生产环境允许演示密钥。
 */
export function assertCronAuthorized(req: Request): void {
  const provided = req.headers.get("x-cron-secret") ?? "";
  const configured = process.env.TRACKING_CRON_SECRET;

  if (configured) {
    if (!safeEqual(provided, configured)) {
      throw new ApiError(401, "CRON_UNAUTHORIZED", "定时任务凭据无效");
    }
    return;
  }

  if (process.env.NODE_ENV === "production") {
    throw new ApiError(500, "CRON_SECRET_NOT_CONFIGURED", "定时任务密钥未配置，已拒绝执行");
  }

  if (!safeEqual(provided, DEMO_CRON_SECRET)) {
    throw new ApiError(401, "CRON_UNAUTHORIZED", "定时任务凭据无效");
  }
}
