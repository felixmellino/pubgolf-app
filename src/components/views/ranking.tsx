"use client";

import { motion } from "motion/react";
import { formatScore } from "@/lib/standings";
import { teamHex } from "@/lib/teams";
import { useEvent } from "../event-provider";
import { Empty, List, cx } from "../ui";

/** Who is ahead: teams with their place and score, best first. */
export function RankingView() {
  const { standings, meId } = useEvent();
  const teams = standings.teams.filter((t) => t.members.length > 0);
  const counted = standings.countedBars.length;

  if (teams.length === 0) return <Empty>No teams yet</Empty>;

  return (
    <div>
      <List>
        <ol className="divide-y divide-line">
          {teams.map((t) => {
            const first = t.rank === 1;
            const mine = t.members.some((m) => m.player.id === meId);
            return (
              <motion.li
                key={t.team.id}
                layout="position"
                transition={{ type: "spring", stiffness: 300, damping: 32 }}
                className={cx("flex min-h-18 items-center gap-4 px-4 py-3", first && "bg-accent-soft")}
              >
                <span className={cx("tabular w-7 shrink-0 text-center text-[24px] font-bold", first ? "text-brand" : "text-muted")}>{t.rank ?? "–"}</span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="size-3 shrink-0 rounded-full" style={{ background: teamHex(t.team.color) }} />
                    <span className={cx("truncate text-[17px]", mine ? "font-bold" : "font-semibold")}>{t.team.name}</span>
                  </span>
                  <span className="mt-0.5 block text-sm text-muted">{t.members.map((m) => m.player.name).join(", ")}</span>
                </span>
                <span className={cx("tabular shrink-0 text-[24px] font-bold", first && "text-brand")}>{formatScore(t.total)}</span>
              </motion.li>
            );
          })}
        </ol>
      </List>
      <p className="mt-3 text-xs text-muted">
        Ø sips per player · {counted} {counted === 1 ? "bar" : "bars"}
      </p>
    </div>
  );
}
