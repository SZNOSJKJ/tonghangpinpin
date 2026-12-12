import { handle, ok } from "@core/api";
import { requireRole } from "@core/auth";
import { prisma } from "@core/db";
import { fetchPolicyFile } from "@core/insurance";

export const POST = handle(async (_req, { params }: { params: { matchId: string } }) => {
  await requireRole(["ADMIN"]);
  const match = await prisma.match.findUnique({ where: { id: params.matchId }, select: { id: true } });
  if (!match) return ok({ status: "NOT_FOUND" }, { status: 404 });

  const status = await fetchPolicyFile(match.id);
  return ok({ status });
});

export const runtime = "nodejs";
