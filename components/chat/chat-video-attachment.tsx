"use client";

import { useState } from "react";
import { VideoOff } from "lucide-react";
import type { MessageAttachment } from "@/types/chat";

export function ChatVideoAttachment({ attachment }: { attachment: MessageAttachment }) {
  const [failed, setFailed] = useState(false);
  const baseUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
  const src = `/api/proxy-file?url=${encodeURIComponent(`${baseUrl}/api/attachments/${attachment.id}?inline=1`)}&inline=true`;

  if (failed) {
    return (
      <div className="flex h-32 items-center justify-center gap-2 rounded-md bg-muted px-3 text-xs text-muted-foreground">
        <VideoOff className="size-4 shrink-0" />
        Video preview unavailable. Use download below.
      </div>
    );
  }

  return (
    <video
      src={src}
      controls
      playsInline
      preload="metadata"
      onError={() => setFailed(true)}
      aria-label={`Video attachment: ${attachment.original_name}`}
      className="block max-h-72 w-full max-w-[min(68vw,360px)] rounded-md bg-black"
    />
  );
}
