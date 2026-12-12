import { createWriteStream } from "node:fs";
import { mkdir, unlink } from "node:fs/promises";
import path from "node:path";
import { prisma } from "@core/db";
import { handle, ok, searchParam, ApiError } from "@core/api";
import { requireRole } from "@core/auth";
import { assertConversationAccess, type ChatAttachment } from "@core/chat/service";
import { uploadDir, uploadRef, readUploadedFile } from "@core/storage";

const UPLOAD_DIR = uploadDir("chat");
const MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED_EXT = new Set([
  ".jpg", ".jpeg", ".png", ".gif", ".webp", ".bmp",
  ".pdf", ".txt", ".csv",
  ".doc", ".docx", ".xls", ".xlsx", ".ppt", ".pptx",
  ".zip", ".rar", ".7z",
]);

const MIME_BY_EXT: Record<string, string> = {
  ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".gif": "image/gif",
  ".webp": "image/webp", ".bmp": "image/bmp", ".pdf": "application/pdf",
  ".txt": "text/plain; charset=utf-8", ".csv": "text/csv; charset=utf-8",
  ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xls": "application/vnd.ms-excel",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".ppt": "application/vnd.ms-powerpoint",
  ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ".zip": "application/zip", ".rar": "application/vnd.rar", ".7z": "application/x-7z-compressed",
};

function contentTypeFor(ext: string): string {
  return MIME_BY_EXT[ext.toLowerCase()] ?? "application/octet-stream";
}

/** 读取原始请求体，超过 maxBytes 立即截断并抛 413，防止超大 body 进入内存 */
async function readCappedBody(req: Request, maxBytes: number): Promise<Buffer> {
  const stream = req.body as unknown as NodeJS.ReadableStream | null;
  if (!stream) return Buffer.alloc(0);
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of stream as unknown as AsyncIterable<Buffer>) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > maxBytes) {
      // 停止读取剩余请求体；不传 error，避免触发未处理的 stream error 事件
      (stream as { destroy?: () => void }).destroy?.();
      throw new ApiError(413, "FILE_TOO_LARGE", "文件不能超过 10MB");
    }
    chunks.push(buf);
  }
  return Buffer.concat(chunks);
}

/** 流式写入文件并实时计数，超过 maxBytes 中断写入、清理部分文件并抛 413 */
async function writeStreamWithLimit(
  stream: ReadableStream<Uint8Array>,
  dest: string,
  maxBytes: number,
): Promise<number> {
  const writer = createWriteStream(dest);
  // 防止未处理的 error 事件导致进程崩溃；错误通过 write/end 回调传播
  writer.on("error", () => {});
  const reader = stream.getReader();
  let written = 0;
  let exceeded = false;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      written += value.length;
      if (written > maxBytes) {
        exceeded = true;
        break;
      }
      await new Promise<void>((resolve, reject) => {
        writer.write(value, (err) => (err ? reject(err) : resolve()));
      });
    }
    if (!exceeded) {
      await new Promise<void>((resolve, reject) => {
        const done = (err?: Error) => (err ? reject(err) : resolve());
        writer.once("error", done);
        writer.end(done);
      });
    }
  } catch (error) {
    writer.destroy();
    await unlink(dest).catch(() => {});
    throw error;
  } finally {
    reader.releaseLock();
  }
  if (exceeded) {
    writer.destroy();
    await unlink(dest).catch(() => {});
    throw new ApiError(413, "FILE_TOO_LARGE", "文件不能超过 10MB");
  }
  return written;
}

/** 上传聊天附件：multipart/form-data，字段 file。需会话写权限（卖家本人 / 已接入客服 / 管理员）。 */
export const POST = handle(async (req, { params }: { params: { id: string } }) => {
  const user = await requireRole(["SELLER", "CS", "ADMIN"]);
  await assertConversationAccess(user, params.id, { write: user.role !== "ADMIN" });

  const conversation = await prisma.conversation.findUnique({
    where: { id: params.id },
    select: { status: true },
  });
  if (!conversation) throw new ApiError(404, "CONVERSATION_NOT_FOUND", "会话不存在");
  if (conversation.status === "CLOSED") {
    throw new ApiError(409, "CONVERSATION_CLOSED", "会话已结束，无法上传附件");
  }

  // 先在原始请求体流上做硬字节上限截断：file.size 可被客户端伪造，
  // 且 App Router 默认无 body 上限，必须在读入内存前就 bound 住，避免超大 body 撑爆内存。
  const raw = await readCappedBody(req, MAX_BYTES + 1024 * 1024);
  const contentType = req.headers.get("content-type") ?? "";
  const form = await new Response(raw, { headers: { "content-type": contentType } })
    .formData()
    .catch(() => {
      throw new ApiError(400, "INVALID_FORM", "请使用 multipart/form-data 上传文件");
    });
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) {
    throw new ApiError(400, "FILE_REQUIRED", "请选择要上传的文件");
  }
  // 客户端声明的 size 仅用于快速拒绝；真实上限在流式写入时再次校验
  if (file.size > MAX_BYTES) throw new ApiError(413, "FILE_TOO_LARGE", "文件不能超过 10MB");
  const ext = path.extname(file.name).toLowerCase();
  if (!ALLOWED_EXT.has(ext)) {
    throw new ApiError(415, "UNSUPPORTED_FILE_TYPE", "不支持的文件类型");
  }

  await mkdir(UPLOAD_DIR, { recursive: true });
  const safeName = `${params.id.slice(0, 8)}-${Date.now()}-${crypto.randomUUID().replace(/-/g, "")}${ext}`;
  const destPath = path.join(UPLOAD_DIR, safeName);
  const size = await writeStreamWithLimit(file.stream(), destPath, MAX_BYTES);

  const attachment: ChatAttachment = {
    ref: uploadRef("chat", safeName),
    name: file.name.slice(0, 255),
    size,
    contentType: contentTypeFor(ext),
  };
  return ok(attachment);
});

/** 下载聊天附件：需会话读权限。私有存储，不经 public 目录。 */
export const GET = handle(async (req, { params }: { params: { id: string } }) => {
  const user = await requireRole(["SELLER", "CS", "ADMIN"]);
  await assertConversationAccess(user, params.id);

  const ref = searchParam(req, "ref");
  const file = await readUploadedFile(ref, "chat");
  if (!file) throw new ApiError(404, "FILE_NOT_FOUND", "附件不存在");

  return new Response(new Uint8Array(file.bytes), {
    headers: {
      "Content-Type": file.contentType,
      "Content-Disposition": `inline; filename="${encodeURIComponent(file.fileName)}"`,
      "Cache-Control": "private, max-age=3600",
    },
  });
});

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
