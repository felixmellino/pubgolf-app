"use client";

import confetti from "canvas-confetti";
import { motion } from "motion/react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { computeAwards } from "@/lib/awards";
import { formatEventDate } from "@/lib/format";
import { formatScore, formatToPar } from "@/lib/standings";
import { useEvent, useSnapshot } from "../event-provider";
import { TrophyIcon } from "../icons";
import { Avatar, Button, Card, SectionTitle, Segmented, cx, initials } from "../ui";

interface Entry {
  id: string;
  name: string;
  emoji?: string;
  isTeam: boolean;
  rank: number | null;
  toPar: number;
  total: number;
}

function fireConfetti() {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const colors = ["#e3a94c", "#f1d39b", "#ebe8e1"];
  const base = { colors, disableForReducedMotion: true, zIndex: 70, ticks: 260, scalar: 0.9 };
  void confetti({ ...base, particleCount: 90, spread: 70, origin: { y: 0.35 } });
  setTimeout(() => void confetti({ ...base, particleCount: 50, angle: 60, spread: 55, origin: { x: 0, y: 0.6 } }), 250);
  setTimeout(() => void confetti({ ...base, particleCount: 50, angle: 120, spread: 55, origin: { x: 1, y: 0.6 } }), 400);
}

// Slots by finishing order (index into the ranked list), shown 2nd · 1st · 3rd.
const PODIUM = [
  { slot: 1, height: "h-24", delay: 0.25 },
  { slot: 0, height: "h-32", delay: 0.45 },
  { slot: 2, height: "h-16", delay: 0.1 },
];

function Podium({ entries }: { entries: Entry[] }) {
  const ranked = entries.filter((e) => e.rank !== null);
  return (
    <div className="mb-8 grid grid-cols-3 items-end gap-2">
      {PODIUM.map(({ slot, height, delay }) => {
        const e = ranked[slot] ?? null;
        // Ties keep their shared rank (two players can both be "2").
        const place = e?.rank ?? slot + 1;
        const first = place === 1;
        return (
          <motion.div
            key={slot}
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay, type: "spring", stiffness: 260, damping: 24 }}
            className="flex flex-col items-center"
          >
            {e ? (
              <>
                {e.isTeam ? (
                  <span
                    className={cx(
                      "tabular mb-2 flex items-center justify-center rounded-full border text-sm",
                      first ? "size-16 border-accent text-accent" : "size-12 border-line-strong text-muted",
                    )}
                  >
                    {initials(e.name)}
                  </span>
                ) : (
                  <div className="mb-2">
                    <Avatar name={e.name} emoji={e.emoji} size={first ? 64 : 48} highlight={first} />
                  </div>
                )}
                <p className={cx("max-w-full truncate px-1 text-center text-sm", first && "font-semibold")}>{e.name}</p>
                <p className={cx("tabular mb-2 text-lg font-semibold", first ? "text-accent" : "text-text")}>{formatToPar(e.toPar)}</p>
              </>
            ) : (
              <p className="mb-2 text-sm text-faint">–</p>
            )}
            <div
              className={cx(
                "flex w-full items-start justify-center rounded-t-xl border border-b-0 pt-2",
                height,
                first ? "border-accent/50 bg-accent-soft" : "border-line bg-surface",
              )}
            >
              <span className={cx("tabular text-2xl font-semibold", first ? "text-accent" : "text-muted")}>{place}</span>
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}

export function Ceremony() {
  const snap = useSnapshot();
  const { standings, admin } = useEvent();
  const { event, teams } = snap;
  const hasTeams = event.mode !== "solo" && teams.length > 0;
  const [view, setView] = useState<"players" | "teams">(event.mode === "teams" ? "teams" : "players");
  const active = hasTeams ? view : "players";

  const entries: Entry[] = useMemo(
    () =>
      active === "teams"
        ? standings.teams.map((t) => ({ id: t.team.id, name: t.team.name, isTeam: true, rank: t.rank, toPar: t.toPar, total: t.total }))
        : standings.players.map((p) => ({
            id: p.player.id,
            name: p.player.name,
            emoji: p.player.emoji,
            isTeam: false,
            rank: p.rank,
            toPar: p.toPar,
            total: p.total,
          })),
    [active, standings],
  );
  const awards = useMemo(() => computeAwards(snap), [snap]);
  const celebrate = useCallback(() => fireConfetti(), []);

  useEffect(() => {
    const t = setTimeout(celebrate, 500);
    return () => clearTimeout(t);
  }, [celebrate]);

  const rest = [...entries.filter((e) => e.rank !== null).slice(3), ...entries.filter((e) => e.rank === null)];
  const dateLabel = formatEventDate(event.event_date);

  return (
    <div>
      <header className="mb-8 text-center">
        <TrophyIcon size={30} className="mx-auto mb-3 text-accent" />
        <p className="text-[13px] text-muted">{dateLabel}</p>
        <h1 className="font-display text-[30px] font-semibold tracking-tight">Siegerehrung</h1>
      </header>

      {hasTeams && (
        <div className="mx-auto mb-8 max-w-56">
          <Segmented
            label="Wertung"
            value={active}
            onChange={setView}
            options={[
              { value: "players", label: "Einzel" },
              { value: "teams", label: "Teams" },
            ]}
          />
        </div>
      )}

      <Podium key={active} entries={entries} />

      {rest.length > 0 && (
        <Card className="divide-y divide-line">
          {rest.map((e) => (
            <div key={e.id} className="flex min-h-12 items-center gap-3 px-4">
              <span className="tabular w-6 text-muted">{e.rank ?? "–"}</span>
              <span className="flex-1 truncate">{e.name}</span>
              <span className="tabular text-xs text-muted">Σ {formatScore(e.total)}</span>
              <span className="tabular w-12 text-right font-semibold">{e.rank === null ? "–" : formatToPar(e.toPar)}</span>
            </div>
          ))}
        </Card>
      )}

      {awards.length > 0 && (
        <>
          <SectionTitle>Statistik</SectionTitle>
          <div className="grid grid-cols-2 gap-2">
            {awards.map((a) => (
              <Card key={a.key} className="p-4">
                <p className="text-xs text-muted">{a.title}</p>
                <p className="tabular mt-1 text-lg font-semibold text-accent">{a.value}</p>
                {a.names.length > 0 && <p className="mt-0.5 truncate text-sm">{a.names.join(", ")}</p>}
                {a.detail && <p className="mt-0.5 text-xs text-faint">{a.detail}</p>}
              </Card>
            ))}
          </div>
        </>
      )}

      <div className="mt-8 space-y-3 text-center">
        <Button variant="ghost" onClick={celebrate}>
          Nochmal Konfetti
        </Button>
        <p className="text-xs text-faint">
          Ergebnis archiviert · schreibgeschützt
          {admin && " · Wieder öffnen im Admin-Bereich"}
        </p>
      </div>
    </div>
  );
}
