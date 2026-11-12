"use client";

import confetti from "canvas-confetti";
import { motion } from "motion/react";
import { useCallback, useEffect, useMemo } from "react";
import { computeAwards } from "@/lib/awards";
import { formatEventDate } from "@/lib/format";
import { formatToPar } from "@/lib/standings";
import { useEvent, useSnapshot } from "../event-provider";
import { TrophyIcon } from "../icons";
import { teamHex } from "@/lib/teams";
import { Avatar, Button, Card, SectionTitle, cx } from "../ui";

interface Entry {
  id: string;
  name: string;
  color: string;
  members: string[];
  rank: number | null;
  toPar: number;
  total: number;
}

function fireConfetti() {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const colors = ["#c6f135", "#2a78d6", "#eb6834", "#e87ba4", "#eda100", "#1baf7a"];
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
                <div className="mb-2 flex -space-x-2">
                  {e.members.slice(0, 4).map((m) => (
                    <Avatar key={m} name={m} color={e.color} size={first ? 40 : 30} />
                  ))}
                </div>
                <p className={cx("max-w-full truncate px-1 text-center font-display", first ? "text-lg font-black" : "text-sm font-bold")}>{e.name}</p>
                <p className="tabular mb-2 text-lg font-black">{e.total} <span className="text-xs font-semibold text-muted">Schlucke</span></p>
              </>
            ) : (
              <p className="mb-2 text-sm text-faint">–</p>
            )}
            <div
              className={cx("flex w-full items-start justify-center rounded-t-2xl pt-2", height)}
              style={{ background: e ? teamHex(e.color) : "var(--color-line)" }}
            >
              <span className="tabular text-3xl font-black text-white">{place}</span>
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
  const { event } = snap;
  const entries: Entry[] = useMemo(
    () =>
      standings.teams.map((t) => ({
        id: t.team.id,
        name: t.team.name,
        color: t.team.color,
        members: t.members.map((m) => m.player.name),
        rank: t.rank,
        toPar: t.toPar,
        total: t.total,
      })),
    [standings],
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
        <span className="mx-auto mb-3 flex size-14 items-center justify-center rounded-full bg-accent text-accent-ink"><TrophyIcon size={28} /></span>
        <p className="text-[13px] text-muted">{dateLabel}</p>
        <h1 className="font-display text-[36px] font-black tracking-tight">Siegerehrung</h1>
      </header>

      <Podium entries={entries} />

      {rest.length > 0 && (
        <Card className="divide-y divide-line">
          {rest.map((e) => (
            <div key={e.id} className="flex min-h-12 items-center gap-3 px-4">
              <span className="tabular w-6 text-muted">{e.rank ?? "–"}</span>
              <span className="flex-1 truncate">{e.name}</span>
              <span className="tabular text-xs text-muted">{formatToPar(e.toPar)} Par</span>
              <span className="tabular w-12 text-right font-black">{e.total}</span>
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
                <p className="tabular mt-1 text-[22px] font-black">{a.value}</p>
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
