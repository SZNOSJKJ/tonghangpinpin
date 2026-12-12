import { ApiError } from "./api";

/**
 * 解析 webhook 共享密钥，fail-closed（与 cron 密钥策略一致）：
 * - 已配置且不是演示值：直接使用；
 * - 未配置 / 仍为演示值：生产环境一律拒绝（500），
 *   仅非生产环境回退到演示值，便于本地联调。
 *
 * 凭证来源集中在此函数，后续替换为密钥管理服务只需改这一处。
 */
export function resolveWebhookSecret(envKey: string, demoValue: string): string {
  const configured = process.env[envKey];
  if (configured && configured.trim() !== "" && configured !== demoValue) {
    return configured;
  }
  if (process.env.NODE_ENV === "production") {
    throw new ApiError(
      500,
      "WEBHOOK_SECRET_NOT_CONFIGURED",
      `webhook 密钥 ${envKey} 未配置或仍为默认演示值，已拒绝回调`,
    );
  }
  return demoValue;
}
