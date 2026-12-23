"use client";

import { motion } from "motion/react";
import { useState } from "react";
import type { PlayerRow } from "@/lib/types";
import { useIsClient } from "@/lib/use-is-client";
import { useEvent, useSnapshot } from "./event-provider";
import { ShareIcon } from "./icons";
import { isIos, isStandalone } from "./install-hint";
import { Avatar, Button, Sheet, cx } from "./ui";

/**
 * One-time "Who are you?" choice. Each character can be claimed by exactly one
 * device; the pick is locked to this device (only the admin can reset it).
 */
export function CharacterPicker() {
  const { players, teams, event } = useSnapshot();
  const { claim, setWatching } = useEvent();
  // iPhones keep Safari and the installed app separate: a pick made in Safari would be lost there.
  const installFirst = useIsClient() && isIos() && !isStandalone();
  const [confirm, setConfirm] = useState<PlayerRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const teamsById = new Map(teams.map((t) => [t.id, t]));
  const sorted = [...players].sort((a, b) => a.name.localeCompare(b.name, "en"));

  return (
    <main className="mx-auto min-h-dvh w-full max-w-lg px-4 pb-12 pt-[max(3rem,env(safe-area-inset-top))]">
      <h1 className="mb-6 text-[32px] font-bold leading-tight tracking-tight">Who are you?</h1>

      {installFirst && (
        <div className="mb-6 rounded-2xl bg-accent-soft px-4 py-3.5 text-[15px]">
          <p className="font-semibold">Install the app first</p>
          <p className="mt-0.5 text-muted">
            <ShareIcon size={15} className="inline align-[-2px]" /> Share → Add to Home Screen. Open it and enter{" "}
            <span className="tabular font-semibold text-text">{event.join_code}</span>.
          </p>
        </div>
      )}

      <ul className="grid grid-cols-3 gap-2">
        {sorted.map((p, i) => {
          const team = p.team_id ? teamsById.get(p.team_id) : null;
          const taken = !!p.claimed_at;
          return (
            <motion.li key={p.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03, duration: 0.25 }}>
              <button
                type="button"
                disabled={taken}
                onClick={() => {
                  setError(null);
                  setConfirm(p);
                }}
                className={cx(
                  "flex w-full flex-col items-center gap-2 rounded-[var(--radius-card)] px-2 py-3 active:bg-surface-2 transition-transform active:scale-[0.97]",
                  taken && "opacity-30",
                )}
              >
                <Avatar name={p.name} color={taken ? null : team?.color} size={64} />
                <span className="w-full truncate text-center text-[15px] font-semibold">{p.name}</span>
                {taken && <span className="sr-only">Taken</span>}
              </button>
            </motion.li>
          );
        })}
      </ul>
      <Button variant="ghost" block className="mt-6" onClick={() => setWatching(true)}>
        Just watching
      </Button>

      <Sheet open={!!confirm} onClose={() => !busy && setConfirm(null)} title={confirm ? `Are you ${confirm.name}?` : ""}>
        {confirm && (
          <div>
            <div className="mb-4 flex items-center gap-3">
              <Avatar name={confirm.name} color={confirm.team_id ? teamsById.get(confirm.team_id)?.color : null} size={48} />
              <p className="text-sm text-muted">Only the admin can change this later.</p>
            </div>
            {error && <p className="mb-3 text-sm text-danger">{error}</p>}
            <div className="grid grid-cols-2 gap-2">
              <Button disabled={busy} onClick={() => setConfirm(null)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  const err = await claim(confirm.id);
                  setBusy(false);
                  if (err) setError(err);
                  else setConfirm(null);
                }}
              >
                {busy ? "Saving…" : "Yes"}
              </Button>
            </div>
          </div>
        )}
      </Sheet>
    </main>
  );
}
