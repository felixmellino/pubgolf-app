"use client";

import { useIsClient } from "@/lib/use-is-client";
import { ShareIcon } from "./icons";
import { Button, CopyButton } from "./ui";

/** Copy, plus the phone's own share menu where there is one. */
export function ShareButtons({ url, title }: { url: string; title: string }) {
  const canShare = useIsClient() && !!navigator.share;
  if (!canShare) return <CopyButton value={url} label="Copy link" variant="primary" block />;
  return (
    <div className="grid grid-cols-2 gap-2">
      <CopyButton value={url} label="Copy link" />
      <Button variant="primary" onClick={() => void navigator.share({ title, url }).catch(() => {})}>
        <ShareIcon size={18} /> Share
      </Button>
    </div>
  );
}
