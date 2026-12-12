import { prisma } from "@core/db";
import { handle, ok, ApiError } from "@core/api";
import { requireRole } from "@core/auth";
import { loadMatchForViewer } from "@core/services/match-view";
import { fetchPolicyFile } from "@core/insurance";
import { readUploadedFile, type UploadedFile } from "@core/storage";

function fileResponse(file: UploadedFile) {
  return new Response(new Uint8Array(file.bytes), {
    headers: {
      "Content-Type": file.contentType,
      "Content-Disposition": `inline; filename="${file.fileName}"`,
      "Cache-Control": "private, no-store",
    },
  });
}

async function servePolicy(ref: string) {
  const file = await readUploadedFile(ref, "policies");
  if (!file) throw new ApiError(404, "POLICY_FILE_NOT_FOUND", "保单文件不存在");
  return fileResponse(file);
}

export const GET = handle(async (_req, { params }: { params: { matchId: string } }) => {
  const user = await requireRole(["SELLER", "ADMIN"]);
  const { match } = await loadMatchForViewer(params.matchId, user);

  const insurance = await prisma.insurance.findUnique({ where: { matchId: match.id } });
  if (!insurance) throw new ApiError(404, "INSURANCE_NOT_FOUND", "该拼单暂无保单");

  if (insurance.fileUrl) return servePolicy(insurance.fileUrl);

  const status = await fetchPolicyFile(match.id);
  if (status === "NOT_FOUND") throw new ApiError(404, "INSURANCE_NOT_FOUND", "该拼单暂无保单");

  const latest = await prisma.insurance.findUnique({ where: { matchId: match.id } });
  if (latest?.fileUrl) return servePolicy(latest.fileUrl);

  return ok({ status: "SYNCING", message: "保单原件同步中，请稍后刷新" }, { status: 202 });
});

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
