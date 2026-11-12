"use client";

import { motion } from "motion/react";
import { useState } from "react";
import type { PlayerRow } from "@/lib/types";
import { useEvent, useSnapshot } from "./event-provider";
import { FlagIcon } from "./icons";
import { Avatar, Button, Sheet, cx } from "./ui";

/**
 * One-time "Who are you?" choice. Each character can be claimed by exactly one
 * device; the pick is locked to this device (only the admin can reset it).
 */
export function CharacterPicker() {
  const { players, teams, event } = useSnapshot();
  const { claim } = useEvent();
  const [confirm, setConfirm] = useState<PlayerRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const teamsById = new Map(teams.map((t) => [t.id, t]));
  const sorted = [...players].sort((a, b) => a.name.localeCompare(b.name, "en"));

  return (
    <main className="mx-auto min-h-dvh w-full max-w-lg px-5 pb-12 pt-[max(3rem,env(safe-area-inset-top))]">
      <div className="mb-8">
        <span className="mb-5 inline-flex size-12 items-center justify-center rounded-full bg-accent text-accent-ink">
          <FlagIcon size={24} />
        </span>
        <p className="text-[13px] font-medium text-muted">{event.name}</p>
        <h1 className="font-display text-[28px] font-semibold leading-tight tracking-tight">Who are you?</h1>
        <p className="mt-2 text-[15px] text-muted">Pick yourself once – it’s locked to this phone.</p>
      </div>

      <ul className="grid grid-cols-3 gap-3">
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
                  "flex w-full flex-col items-center gap-2 rounded-[var(--radius-card)] bg-surface px-2 pb-3 pt-4 shadow-[var(--shadow-card)] transition-transform active:scale-[0.97]",
                  taken && "opacity-40 shadow-none",
                )}
              >
                <Avatar name={p.name} color={taken ? null : team?.color} size={52} />
                <span className="w-full truncate text-center text-[14px] font-medium">{p.name}</span>
                <span className="w-full truncate text-center text-[11px] text-muted">{taken ? "Taken" : (team?.name ?? " ")}</span>
              </button>
            </motion.li>
          );
        })}
      </ul>
      <p className="mt-6 text-center text-xs text-muted">Character taken by mistake? The admin can reset it.</p>

      <Sheet open={!!confirm} onClose={() => !busy && setConfirm(null)} title={confirm ? `Are you ${confirm.name}?` : ""}>
        {confirm && (
          <div>
            <div className="mb-4 flex items-center gap-3">
              <Avatar name={confirm.name} color={confirm.team_id ? teamsById.get(confirm.team_id)?.color : null} size={48} />
              <p className="text-sm text-muted">You can only pick once. After that, only the admin can change it.</p>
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
                {busy ? "Saving…" : `Yes, I’m ${confirm.name}`}
              </Button>
            </div>
          </div>
        )}
      </Sheet>
    </main>
  );
}
