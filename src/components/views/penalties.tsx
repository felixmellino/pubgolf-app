"use client";

import { AnimatePresence, motion } from "motion/react";
import { formatStrokesDelta, timeOf } from "@/lib/format";
import { useEvent, useSnapshot } from "../event-provider";
import { Avatar, Card, Empty, PageTitle, SectionTitle, cx } from "../ui";

function ValueBadge({ strokes, size = "md" }: { strokes: number; size?: "md" | "lg" }) {
  const bonus = strokes < 0;
  return (
    <span
      className={cx(
        "tabular inline-flex shrink-0 items-center justify-center rounded-2xl font-black",
        size === "lg" ? "h-14 min-w-14 px-3 text-[26px]" : "h-8 min-w-11 px-2 text-[15px]",
        bonus ? "bg-accent text-accent-ink" : "bg-hot text-white",
      )}
    >
      {formatStrokesDelta(strokes)}
    </span>
  );
}

export function PenaltiesView() {
  const { penaltyTypes, penaltyLog, players, teams, bars } = useSnapshot();
  const { meId } = useEvent();
  const playersById = new Map(players.map((p) => [p.id, p]));
  const teamsById = new Map(teams.map((t) => [t.id, t]));
  const barName = (id: string | null) => (id ? bars.find((b) => b.id === id)?.name : undefined);

  // Penalty strokes per player (bonuses excluded) for the "Strafenkönig" ranking.
  const perPlayer = new Map<string, { strokes: number; count: number }>();
  for (const p of penaltyLog) {
    if (!p.player_id || p.strokes <= 0) continue;
    const cur = perPlayer.get(p.player_id) ?? { strokes: 0, count: 0 };
    perPlayer.set(p.player_id, { strokes: cur.strokes + p.strokes, count: cur.count + 1 });
  }
  const kings = [...perPlayer.entries()]
    .map(([id, v]) => ({ player: playersById.get(id), ...v }))
    .filter((k) => k.player)
    .sort((a, b) => b.strokes - a.strokes || b.count - a.count)
    .slice(0, 3);

  return (
    <div>
      <PageTitle eyebrow="Each one costs extra sips">Penalties</PageTitle>

      {penaltyTypes.length === 0 ? (
        <Empty>No penalties defined yet.</Empty>
      ) : (
        <div className="grid grid-cols-1 gap-3">
          {penaltyTypes.map((p) => (
            <Card key={p.id} className="flex items-center gap-4 p-4">
              <ValueBadge strokes={p.strokes} size="lg" />
              <div className="min-w-0">
                <p className="font-display text-[18px] font-extrabold tracking-tight">{p.name}</p>
                {p.description && <p className="text-sm text-muted">{p.description}</p>}
              </div>
            </Card>
          ))}
        </div>
      )}

      {kings.length > 0 && (
        <>
          <SectionTitle>Penalty king</SectionTitle>
          <Card className="divide-y divide-line">
            {kings.map((k, i) => {
              const team = k.player!.team_id ? teamsById.get(k.player!.team_id) : null;
              return (
                <div key={k.player!.id} className="flex items-center gap-3 px-4 py-3">
                  <span className="tabular w-5 text-lg font-black text-muted">{i + 1}</span>
                  <Avatar name={k.player!.name} color={team?.color} size={36} ring={k.player!.id === meId} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{k.player!.name}</p>
                    <p className="text-xs text-muted">{k.count}× penalized</p>
                  </div>
                  <ValueBadge strokes={k.strokes} />
                </div>
              );
            })}
          </Card>
        </>
      )}

      <SectionTitle>Ticker</SectionTitle>
      {penaltyLog.length === 0 ? (
        <Empty>Everyone’s behaving so far. 😇</Empty>
      ) : (
        <Card className="overflow-hidden">
          <ul className="divide-y divide-line">
            <AnimatePresence initial={false}>
              {penaltyLog.map((p) => {
                const player = p.player_id ? playersById.get(p.player_id) : null;
                const team = player?.team_id ? teamsById.get(player.team_id) : p.team_id ? teamsById.get(p.team_id) : null;
                const who = player?.name ?? (team ? `Team ${team.name}` : "?");
                const where = barName(p.bar_id);
                return (
                  <motion.li
                    key={p.id}
                    layout
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    className="flex items-center gap-3 px-4 py-3"
                  >
                    <Avatar name={player?.name ?? team?.name ?? "?"} color={team?.color} size={36} ring={!!player && player.id === meId} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px]">
                        <span className="font-bold">{who}</span> · {p.label}
                      </p>
                      <p className="truncate text-xs text-muted">
                        {timeOf(p.created_at)}
                        {where && ` · ${where}`}
                        {p.note && ` · ${p.note}`}
                      </p>
                    </div>
                    <ValueBadge strokes={p.strokes} />
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>
        </Card>
      )}
    </div>
  );
}
