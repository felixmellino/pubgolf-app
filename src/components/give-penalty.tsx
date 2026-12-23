"use client";

import { useState } from "react";
import { teamHex } from "@/lib/teams";
import type { BarRow } from "@/lib/types";
import { useSnapshot } from "./event-provider";
import { WarningIcon } from "./icons";
import { PenaltySheet, type Target } from "./penalty-sheet";
import { Avatar, Button, Sheet } from "./ui";

/** Pick who gets it, then the penalty. It is noted at `bar`. */
export function GivePenalty({ bar }: { bar: BarRow }) {
  const { players, teams } = useSnapshot();
  const [picking, setPicking] = useState(false);
  const [target, setTarget] = useState<Target | null>(null);
  const sorted = [...players].sort((a, b) => a.name.localeCompare(b.name, "en"));
  const pick = (t: Target) => {
    setPicking(false);
    setTarget(t);
  };
  return (
    <>
      <Button block className="mb-3" onClick={() => setPicking(true)}>
        <WarningIcon size={18} /> Penalty
      </Button>
      <Sheet open={picking} onClose={() => setPicking(false)} title="Who?">
        <div className="grid grid-cols-4 gap-1">
          {sorted.map((p) => (
            <button key={p.id} type="button" onClick={() => pick({ kind: "player", player: p })} className="flex flex-col items-center gap-1.5 rounded-2xl px-1 py-2.5 active:bg-surface-2">
              <Avatar name={p.name} color={teams.find((t) => t.id === p.team_id)?.color} size={48} />
              <span className="w-full truncate text-center text-sm font-medium">{p.name}</span>
            </button>
          ))}
        </div>
        <div className="mt-4 divide-y divide-line border-t border-line">
          {teams.map((t) => (
            <button key={t.id} type="button" onClick={() => pick({ kind: "team", team: t })} className="flex min-h-12 w-full items-center gap-3 text-left text-[15px] font-medium active:bg-surface-2">
              <span className="size-3 rounded-full" style={{ background: teamHex(t.color) }} />
              {t.name}
            </button>
          ))}
        </div>
      </Sheet>
      {target && <PenaltySheet target={target} bar={bar} onClose={() => setTarget(null)} />}
    </>
  );
}
