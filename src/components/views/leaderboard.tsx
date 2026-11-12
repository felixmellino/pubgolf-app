"use client";

import { LayoutGroup, motion } from "motion/react";
import Link from "next/link";
import { useState } from "react";
import { formatRank, formatScore, formatToPar, isTied, type PlayerStanding, type TeamStanding } from "@/lib/standings";
import { useEvent, useSnapshot } from "../event-provider";
import { Avatar, Card, Empty, Segmented, TeamTag, cx, initials } from "../ui";
import { Ceremony } from "./ceremony";

const rowTransition = { type: "spring", stiffness: 420, damping: 38, mass: 0.8 } as const;

function NowNext() {
  const { bars, event } = useSnapshot();
  const { code } = useEvent();
  if (bars.length === 0) return null;
  const idx = bars.findIndex((b) => b.id === event.current_bar_id);
  const current = idx >= 0 ? bars[idx] : null;
  const next = bars[idx + 1] ?? (idx < 0 ? bars[0] : null);
  return (
    <Link href={`/e/${code}/route`} className="mb-6 block">
      <Card className="grid grid-cols-2 divide-x divide-line">
        <div className="p-4">
          <p className="text-xs text-muted">{current ? `Jetzt · Loch ${idx + 1}` : "Start"}</p>
          <p className="mt-0.5 truncate font-display font-semibold text-accent">{current?.name ?? "Noch nicht gestartet"}</p>
          {current && (
            <p className="truncate text-xs text-muted">
              Par {current.par}
              {current.drink && ` · ${current.drink}`}
            </p>
          )}
        </div>
        <div className="p-4">
          <p className="text-xs text-muted">Als Nächstes</p>
          <p className="mt-0.5 truncate font-display font-semibold">{next?.name ?? "Ziel"}</p>
          {next && <p className="truncate text-xs text-muted">Par {next.par}</p>}
        </div>
      </Card>
    </Link>
  );
}

function Row({
  rank,
  leader,
  me,
  children,
  toPar,
  total,
  id,
}: {
  rank: string;
  leader: boolean;
  me?: boolean;
  children: React.ReactNode;
  toPar: string;
  total: string;
  id: string;
}) {
  return (
    <motion.li
      layout="position"
      layoutId={id}
      transition={rowTransition}
      className={cx(
        "flex min-h-16 items-center gap-3 rounded-2xl border px-3.5 py-2.5",
        leader ? "border-accent/45 bg-accent-soft" : "border-line bg-surface",
        me && !leader && "border-line-strong",
      )}
    >
      <span className={cx("tabular w-8 shrink-0 text-center text-lg", leader ? "font-semibold text-accent" : "text-muted")}>{rank}</span>
      <div className="flex min-w-0 flex-1 items-center gap-3">{children}</div>
      <div className="shrink-0 text-right">
        <p className={cx("tabular text-[22px] font-semibold leading-none", leader && "text-accent")}>{toPar}</p>
        <p className="tabular mt-1 text-xs text-muted">Σ {total}</p>
      </div>
    </motion.li>
  );
}

function PlayerList({ list, barCount }: { list: PlayerStanding[]; barCount: number }) {
  const { meId, snapshot } = useEvent();
  const showTeams = snapshot?.event.mode !== "solo";
  if (list.length === 0) return <Empty>Noch keine Spieler.</Empty>;
  return (
    <ul className="space-y-2">
      {list.map((s) => (
        <Row
          key={s.player.id}
          id={`p-${s.player.id}`}
          rank={formatRank(s.rank, isTied(list, s))}
          leader={s.rank === 1}
          me={s.player.id === meId}
          toPar={s.rank === null ? "–" : formatToPar(s.toPar)}
          total={formatScore(s.total)}
        >
          <Avatar name={s.player.name} emoji={s.player.emoji} size={38} highlight={s.player.id === meId} />
          <div className="min-w-0">
            <p className="truncate text-[15px]">
              {s.player.name}
              {s.player.id === meId && <span className="ml-2 text-xs text-accent">Du</span>}
            </p>
            <div className="flex items-center gap-3 text-xs text-muted">
              <span className="tabular">
                {s.holesPlayed}/{barCount}
              </span>
              {showTeams && s.team && <TeamTag name={s.team.name} />}
            </div>
          </div>
        </Row>
      ))}
    </ul>
  );
}

function TeamList({ list, barCount }: { list: TeamStanding[]; barCount: number }) {
  const { meId } = useEvent();
  if (list.length === 0) return <Empty>Noch keine Teams.</Empty>;
  return (
    <ul className="space-y-2">
      {list.map((t) => {
        const mine = t.members.some((m) => m.player.id === meId);
        return (
          <Row
            key={t.team.id}
            id={`t-${t.team.id}`}
            rank={formatRank(t.rank, isTied(list, t))}
            leader={t.rank === 1}
            me={mine}
            toPar={t.rank === null ? "–" : formatToPar(t.toPar)}
            total={formatScore(t.total)}
          >
            <span
              className={cx(
                "tabular inline-flex size-[38px] shrink-0 items-center justify-center rounded-full border text-xs",
                t.rank === 1 ? "border-accent/60 text-accent" : "border-line text-muted",
              )}
            >
              {initials(t.team.name)}
            </span>
            <div className="min-w-0">
              <p className="truncate text-[15px]">
                {t.team.name}
                {mine && <span className="ml-2 text-xs text-accent">Dein Team</span>}
              </p>
              <div className="flex items-center gap-2 text-xs text-muted">
                <span className="tabular">
                  {t.holesPlayed}/{barCount}
                </span>
                <span className="flex -space-x-1.5">
                  {t.members.slice(0, 6).map((m) => (
                    <Avatar key={m.player.id} name={m.player.name} emoji={m.player.emoji} size={20} />
                  ))}
                </span>
              </div>
            </div>
          </Row>
        );
      })}
    </ul>
  );
}

export function LeaderboardView() {
  const snap = useSnapshot();
  const { standings } = useEvent();
  const { event, teams, bars } = snap;
  const hasTeams = event.mode !== "solo" && teams.length > 0;
  const [view, setView] = useState<"teams" | "players">(event.mode === "teams" ? "teams" : "players");
  const active = hasTeams ? view : "players";

  if (event.status === "finished") return <Ceremony />;

  return (
    <div>
      <NowNext />
      <div className="mb-4 flex items-center justify-between gap-3">
        <h1 className="font-display text-[22px] font-semibold tracking-tight">Leaderboard</h1>
        {hasTeams && (
          <div className="w-48">
            <Segmented
              label="Rangliste"
              value={active}
              onChange={setView}
              options={[
                { value: "players", label: "Einzel" },
                { value: "teams", label: "Teams" },
              ]}
            />
          </div>
        )}
      </div>
      <LayoutGroup id={active}>
        {active === "teams" ? (
          <TeamList list={standings.teams} barCount={bars.length} />
        ) : (
          <PlayerList list={standings.players} barCount={bars.length} />
        )}
      </LayoutGroup>
      <p className="mt-4 text-center text-xs text-faint">Niedrigster Score gewinnt · Wertung nach Schlägen zum Par</p>
    </div>
  );
}
