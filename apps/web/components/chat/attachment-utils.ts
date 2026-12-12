/** 与后端 ChatAttachment 对齐的前端类型 */
export interface ChatAttachment {
  ref: string;
  name: string;
  size: number;
  contentType: string;
}

/** 生成聊天附件的鉴权下载地址 */
export function attachmentUrl(conversationId: string, ref: string): string {
  return `/api/conversations/${conversationId}/attachments?ref=${encodeURIComponent(ref)}`;
}

export function isImage(contentType: string): boolean {
  return contentType.startsWith("image/");
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const value = bytes / Math.pow(1024, i);
  return `${value >= 10 || i === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[i]}`;
}

/** 聊天附件允许的扩展名（与后端 ALLOWED_EXT 保持一致） */
export const CHAT_ACCEPT =
  ".jpg,.jpeg,.png,.gif,.webp,.bmp,.pdf,.txt,.csv,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip,.rar,.7z";

export const CHAT_MAX_BYTES = 10 * 1024 * 1024;
