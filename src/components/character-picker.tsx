"use client";

import { motion } from "motion/react";
import { useEvent, useSnapshot } from "./event-provider";
import { FlagIcon } from "./icons";
import { Avatar } from "./ui";

/** One-time "Wer bist du?" choice. Saved on this device and reused for later events. */
export function CharacterPicker({ onDone, compact }: { onDone?: () => void; compact?: boolean }) {
  const { players, teams, event } = useSnapshot();
  const { setMe, meId } = useEvent();
  const teamsById = new Map(teams.map((t) => [t.id, t]));
  const sorted = [...players].sort((a, b) => a.name.localeCompare(b.name, "de"));

  const grid = (
      <ul className="grid grid-cols-3 gap-3">
        {sorted.map((p, i) => {
          const team = p.team_id ? teamsById.get(p.team_id) : null;
          const selected = p.id === meId;
          return (
            <motion.li
              key={p.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.03, duration: 0.25 }}
            >
              <button
                type="button"
                onClick={() => {
                  setMe(p.id);
                  onDone?.();
                }}
                aria-pressed={selected}
                className="flex w-full flex-col items-center gap-2 rounded-[var(--radius-card)] bg-surface px-2 pb-3 pt-4 shadow-[var(--shadow-card)] transition-transform active:scale-[0.97]"
              >
                <Avatar name={p.name} color={team?.color} size={64} ring={selected} />
                <span className="w-full truncate text-center font-display text-[15px] font-bold">{p.name}</span>
                <span className="w-full truncate text-center text-[11px] font-medium text-muted">{team?.name ?? "\u00a0"}</span>
              </button>
            </motion.li>
          );
        })}
      </ul>
  );

  if (compact) return <div className="bg-bg px-5 py-4">{grid}</div>;

  return (
    <main className="mx-auto min-h-dvh w-full max-w-lg px-5 pb-12 pt-[max(3rem,env(safe-area-inset-top))]">
      <div className="mb-8">
        <span className="mb-5 inline-flex size-12 items-center justify-center rounded-full bg-accent text-accent-ink">
          <FlagIcon size={24} />
        </span>
        <p className="text-[13px] font-medium text-muted">{event.name}</p>
        <h1 className="font-display text-[36px] font-extrabold leading-none tracking-tight">Wer bist du?</h1>
        <p className="mt-3 text-[15px] text-muted">Einmal auswählen – dein Gerät merkt sich das.</p>
      </div>

      {grid}
    </main>
  );
}
