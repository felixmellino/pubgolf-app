"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { openBars } from "@/lib/standings";
import { useEvent, useSnapshot } from "./event-provider";
import { OpenBarsNotice } from "./open-bars-notice";
import { Button, Sheet } from "./ui";

/** Confirms finishing the event, shows what is still missing, then opens the ceremony. */
export function FinishEventSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const snap = useSnapshot();
  const { runAdmin, queue, code } = useEvent();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const gaps = openBars(snap, snap.event.current_bar_id);
  // A finished event rejects scores, so anything still queued would be lost.
  const unsent = queue.pending.length;

  return (
    <Sheet open={open} onClose={onClose} title="Finish event?">
      <p className="text-sm leading-relaxed text-muted">
        This starts the awards ceremony and archives the result as read-only. You can reopen the event later if
        something needs fixing.
      </p>
      <OpenBarsNotice bars={gaps} className="mt-4" />
      {unsent > 0 && (
        <p className="mt-4 text-sm font-medium text-danger" role="status">
          {unsent} {unsent === 1 ? "entry hasn’t" : "entries haven’t"} been sent yet. You can finish once you’re back online.
        </p>
      )}
      <div className="mt-6 grid grid-cols-2 gap-2">
        <Button onClick={onClose}>Cancel</Button>
        <Button
          variant="primary"
          disabled={busy || unsent > 0}
          onClick={async () => {
            setBusy(true);
            try {
              await runAdmin({ action: "setStatus", status: "finished" });
              onClose();
              router.push(`/e/${code}`);
            } catch {
              // runAdmin already showed the reason.
            } finally {
              setBusy(false);
            }
          }}
        >
          {gaps.length > 0 ? "Finish anyway" : "Finish"}
        </Button>
      </div>
    </Sheet>
  );
}
