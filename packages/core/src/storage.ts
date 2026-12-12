import { readFile } from "node:fs/promises";
import path from "node:path";

/** 私有上传根目录：不放在 public 下，文件只能经鉴权接口读取（可用 UPLOAD_ROOT 覆盖） */
export const UPLOAD_ROOT = process.env.UPLOAD_ROOT ?? path.join(process.cwd(), "uploads");

export function uploadDir(...segments: string[]): string {
  return path.join(UPLOAD_ROOT, ...segments);
}

/** 入库用的逻辑引用，形如 /uploads/receipts/xxx.jpg；不对应可直接访问的静态地址 */
export function uploadRef(subdir: string, fileName: string): string {
  return `/uploads/${subdir}/${fileName}`;
}

/** 由入库引用还原私有文件绝对路径；子目录不匹配或疑似路径穿越时返回 null */
export function resolveUploadRef(ref: string | null | undefined, subdir: string): string | null {
  if (!ref) return null;
  const prefix = `/uploads/${subdir}/`;
  if (!ref.startsWith(prefix)) return null;
  const fileName = ref.slice(prefix.length);
  if (!fileName || fileName.includes("/") || fileName.includes("\\") || fileName.includes("..")) {
    return null;
  }
  return path.join(UPLOAD_ROOT, subdir, fileName);
}

const CONTENT_TYPES: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".bmp": "image/bmp",
  ".pdf": "application/pdf",
  ".txt": "text/plain; charset=utf-8",
  ".csv": "text/csv; charset=utf-8",
  ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xls": "application/vnd.ms-excel",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".ppt": "application/vnd.ms-powerpoint",
  ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ".zip": "application/zip",
  ".rar": "application/vnd.rar",
  ".7z": "application/x-7z-compressed",
};

export interface UploadedFile {
  bytes: Buffer;
  fileName: string;
  contentType: string;
}

/** 按入库引用读取私有文件；文件不存在时返回 null */
export async function readUploadedFile(
  ref: string | null | undefined,
  subdir: string,
): Promise<UploadedFile | null> {
  const absolutePath = resolveUploadRef(ref, subdir);
  if (!absolutePath) return null;
  const bytes = await readFile(absolutePath).catch(() => null);
  if (!bytes) return null;
  return {
    bytes,
    fileName: path.basename(absolutePath),
    contentType: CONTENT_TYPES[path.extname(absolutePath).toLowerCase()] ?? "application/octet-stream",
  };
}
