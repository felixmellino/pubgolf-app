"use client";

import { AnimatePresence, motion } from "motion/react";
import { formatStrokesDelta, timeOf } from "@/lib/format";
import { useEvent, useSnapshot } from "../event-provider";
import { Avatar, Empty, List, SectionTitle, cx } from "../ui";

function Value({ strokes }: { strokes: number }) {
  return (
    <span className={cx("tabular w-9 shrink-0 text-right text-[17px] font-bold", strokes < 0 ? "text-brand" : "text-danger")}>{formatStrokesDelta(strokes)}</span>
  );
}

export function PenaltiesView() {
  const { penaltyTypes, penaltyLog, players, teams, bars } = useSnapshot();
  const { meId } = useEvent();
  const playersById = new Map(players.map((p) => [p.id, p]));
  const teamsById = new Map(teams.map((t) => [t.id, t]));
  const barName = (id: string | null) => (id ? bars.find((b) => b.id === id)?.name : undefined);

  // Penalty strokes per player (bonuses excluded) for the "Penalty king" ranking.
  const perPlayer = new Map<string, number>();
  for (const p of penaltyLog) {
    if (p.player_id && p.strokes > 0) perPlayer.set(p.player_id, (perPlayer.get(p.player_id) ?? 0) + p.strokes);
  }
  const kings = [...perPlayer.entries()]
    .flatMap(([id, strokes]) => (playersById.has(id) ? [{ player: playersById.get(id)!, strokes }] : []))
    .sort((a, b) => b.strokes - a.strokes)
    .slice(0, 3);

  return (
    <div>
      {penaltyTypes.length === 0 ? (
        <Empty>No penalties yet</Empty>
      ) : (
        <List>
          {penaltyTypes.map((p) => (
            <div key={p.id} className="flex min-h-13 items-center gap-3 px-4 py-2">
              <div className="min-w-0 flex-1">
                <p className="text-[17px] font-medium leading-snug">{p.name}</p>
                {p.description && <p className="text-sm text-muted">{p.description}</p>}
              </div>
              <Value strokes={p.strokes} />
            </div>
          ))}
        </List>
      )}

      {kings.length > 0 && (
        <>
          <SectionTitle>Penalty king</SectionTitle>
          <List>
            {kings.map(({ player, strokes }) => (
              <div key={player.id} className="flex min-h-14 items-center gap-3 px-4">
                <Avatar name={player.name} color={player.team_id ? teamsById.get(player.team_id)?.color : null} size={32} />
                <p className={cx("min-w-0 flex-1 truncate text-[17px]", player.id === meId ? "font-semibold" : "font-medium")}>{player.name}</p>
                <Value strokes={strokes} />
              </div>
            ))}
          </List>
        </>
      )}

      {penaltyLog.length > 0 && (
        <>
          <SectionTitle>Latest</SectionTitle>
          <ul className="-mx-4 divide-y divide-line border-y border-line">
            <AnimatePresence initial={false}>
              {penaltyLog.map((p) => {
                const player = p.player_id ? playersById.get(p.player_id) : null;
                const team = player?.team_id ? teamsById.get(player.team_id) : p.team_id ? teamsById.get(p.team_id) : null;
                const who = player?.name ?? team?.name ?? "?";
                return (
                  <motion.li
                    key={p.id}
                    layout="position"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="flex min-h-14 items-center gap-3 px-4 py-2"
                  >
                    <Avatar name={who} color={team?.color} size={32} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px]">
                        <span className="font-semibold">{who}</span> {p.label}
                      </p>
                      <p className="truncate text-xs text-muted">{[timeOf(p.created_at), barName(p.bar_id), p.note].filter(Boolean).join(" · ")}</p>
                    </div>
                    <Value strokes={p.strokes} />
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>
        </>
      )}
    </div>
  );
}
