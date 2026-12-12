import { handle, ok } from "@core/api";
import { requireRole } from "@core/auth";
import { loadMatchForViewer } from "@core/services/match-view";
import { toPublicShipment } from "@core/serializers/shipment";
import { getPlatformPayee, toPaymentView } from "@core/services/payments";
import { failOverdueMatchPayments } from "@core/services/payment-timeout";

export const GET = handle(async (_req, { params }: { params: { matchId: string } }) => {
  const user = await requireRole(["SELLER", "ADMIN"]);
  // 读取费用前先收敛超时未支付的拼单
  await failOverdueMatchPayments({ matchId: params.matchId });
  const { match } = await loadMatchForViewer(params.matchId, user);

  return ok({
    matchId: match.id,
    code: match.code,
    matchType: match.matchType,
    status: match.status,
    paymentDeadline: match.paymentDeadline?.toISOString() ?? null,
    feeSnapshot:
      user.role === "ADMIN" && match.fees[0]
        ? {
            payload: match.fees[0].payload,
            formula: match.fees[0].formula,
            createdAt: match.fees[0].createdAt.toISOString(),
          }
        : null,
    parties: match.parties.map((party) => {
      const lastMile = match.payments.find(
        (payment) => payment.userId === party.userId && payment.type === "LAST_MILE",
      );
      return {
        userId: party.userId,
        company: party.userId === user.id || user.role === "ADMIN" ? party.user.company : null,
        isMe: party.userId === user.id,
        shipment: toPublicShipment(party.shipment),
        productName: party.userId === user.id ? party.shipment.productName : undefined,
        chargeableKg: party.shipment.chargeableKg.toFixed(2),
        originalFreight: party.originalFreight.toFixed(2),
        netSaving: party.netSaving.toFixed(2),
        payFreight: party.payFreight.toFixed(2),
        payPlatform: party.payPlatform.toFixed(2),
        payLastMile: lastMile ? lastMile.amount.toFixed(2) : "0.00",
        paidTotal: party.payFreight
          .plus(party.payPlatform)
          .plus(lastMile ? Number(lastMile.amount) : 0)
          .toFixed(2),
        confirmedAt: party.confirmedAt?.toISOString() ?? null,
      };
    }),
    payments: match.payments.map((payment) => {
      const view = toPaymentView(payment);
      const isMe = payment.userId === user.id;
      // 非本人且非管理员的支付单只保留状态类字段，避免回单、流水号等财务信息横向暴露
      if (user.role !== "ADMIN" && !isMe) {
        return {
          ...view,
          proofUrl: null,
          bankRef: null,
          channelRef: null,
          rejectReason: null,
          submittedAt: null,
          confirmedAt: null,
          refundedAt: null,
          refundedBy: null,
          isMe,
        };
      }
      return { ...view, isMe };
    }),
    payee: getPlatformPayee(),
    totals: {
      freightTotal: match.freightTotal.toFixed(2),
      platformFee: match.platformFee.toFixed(2),
      savingTotal: match.savingTotal.toFixed(2),
      payFreightSum: match.parties.reduce((acc, party) => acc + Number(party.payFreight), 0).toFixed(2),
      payPlatformSum: match.parties.reduce((acc, party) => acc + Number(party.payPlatform), 0).toFixed(2),
      lastMileSum: match.payments
        .filter((payment) => payment.type === "LAST_MILE")
        .reduce((acc, payment) => acc + payment.amount.toNumber(), 0)
        .toFixed(2),
    },
    insurance: match.insurance
      ? {
          policyNo: match.insurance.policyNo,
          amount: match.insurance.amount.toFixed(2),
          insurerName: match.insurance.insurerName,
          coverage: match.insurance.coverage,
          startAt: match.insurance.startAt.toISOString(),
          endAt: match.insurance.endAt.toISOString(),
        }
      : null,
  });
});

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
