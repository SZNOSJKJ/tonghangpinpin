"use client";

import { cn } from "@core/utils";
import { type ChatAttachment, attachmentUrl, isImage, formatBytes } from "./attachment-utils";

interface AttachmentViewProps {
  attachments: ChatAttachment[];
  conversationId: string;
  isMine?: boolean;
  /** compact 模式用于悬浮客服窗 */
  compact?: boolean;
}

export function AttachmentView({ attachments, conversationId, isMine, compact }: AttachmentViewProps) {
  if (!attachments?.length) return null;
  const images = attachments.filter((a) => isImage(a.contentType));
  const files = attachments.filter((a) => !isImage(a.contentType));

  return (
    <div className={cn("space-y-1.5", compact ? "max-w-[220px]" : "max-w-full")}>
      {images.length > 0 ? (
        <div className={cn("grid gap-1.5", compact ? "grid-cols-2" : "grid-cols-3")}>
          {images.map((img) => {
            const url = attachmentUrl(conversationId, img.ref);
            return (
              <a
                key={img.ref}
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="block overflow-hidden rounded-md border border-black/10 hover:opacity-90"
                title={img.name}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={url}
                  alt={img.name}
                  className={cn("w-full object-cover", compact ? "h-24" : "h-32")}
                  loading="lazy"
                />
              </a>
            );
          })}
        </div>
      ) : null}
      {files.length > 0 ? (
        <div className="space-y-1">
          {files.map((file) => {
            const url = attachmentUrl(conversationId, file.ref);
            return (
              <a
                key={file.ref}
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className={cn(
                  "flex items-center gap-2 rounded-md border px-2 py-1.5 text-xs transition-colors",
                  isMine
                    ? "border-white/20 bg-white/10 hover:bg-white/20"
                    : "border-border bg-background hover:bg-muted",
                )}
              >
                <svg
                  className="h-4 w-4 shrink-0"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                  <path d="M14 2v6h6" />
                </svg>
                <span className="min-w-0 flex-1 truncate">{file.name}</span>
                <span className={cn("shrink-0", isMine ? "text-primary-foreground/60" : "hint")}>
                  {formatBytes(file.size)}
                </span>
              </a>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
