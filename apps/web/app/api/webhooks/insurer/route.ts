import { handle, ok, ApiError } from "@core/api";
import { resolveWebhookSecret } from "@core/webhook-secret";
import { requireRole } from "@core/auth";
import { prisma } from "@core/db";
import { fetchPolicyFile, verifyInsurerSignature } from "@core/insurance";

/** 保险渠道回调：验签 + 时间窗 + 幂等，文件由服务端自动取回 */
export const POST = handle(async (req) => {
  const rawBody = await req.text();
  const secret = resolveWebhookSecret("INSURER_WEBHOOK_SECRET", "insurer-demo-secret");

  const verified = verifyInsurerSignature({
    rawBody,
    timestamp: req.headers.get("x-insurer-timestamp"),
    signature: req.headers.get("x-insurer-signature"),
    secret,
  });
  if (!verified.ok) throw new ApiError(401, verified.code, "保险回调验签失败");

  const body = JSON.parse(rawBody) as { externalPolicyId?: string };
  if (!body.externalPolicyId) throw new ApiError(422, "POLICY_ID_REQUIRED", "缺少 externalPolicyId");

  const insurance = await prisma.insurance.findUnique({
    where: { externalPolicyId: body.externalPolicyId },
    select: { matchId: true },
  });
  if (!insurance) throw new ApiError(404, "INSURANCE_NOT_FOUND", "保单不存在");

  const status = await fetchPolicyFile(insurance.matchId);
  return ok({ status, matchId: insurance.matchId });
});

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
