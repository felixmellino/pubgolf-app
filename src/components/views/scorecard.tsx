"use client";

import { useEffect, useRef, useState } from "react";
import { formatStrokesDelta, newId, timeOf } from "@/lib/format";
import { formatToPar, holeLabel } from "@/lib/standings";
import type { BarRow, PlayerRow, TeamRow } from "@/lib/types";
import { useEvent, useSnapshot } from "../event-provider";
import { ChevronRightIcon, CloseIcon, PlusIcon } from "../icons";
import { teamHex } from "@/lib/teams";
import { Avatar, Button, Card, Empty, Field, IconButton, PageTitle, Segmented, Sheet, Stepper, cx, useToast } from "../ui";

// ---------------------------------------------------------------------------
// Penalties & bonuses sheet (admin)
// ---------------------------------------------------------------------------

type Target = { kind: "player"; player: PlayerRow } | { kind: "team"; team: TeamRow };

function PenaltySheet({ target, bar, onClose }: { target: Target; bar: BarRow | null; onClose: () => void }) {
  const { penaltyTypes, penaltyLog, bars } = useSnapshot();
  const { submit } = useEvent();
  const toast = useToast();
  const [label, setLabel] = useState("");
  const [value, setValue] = useState(1);
  const [note, setNote] = useState("");

  const name = target.kind === "player" ? target.player.name : target.team.name;
  const targetIds = target.kind === "player" ? { playerId: target.player.id } : { teamId: target.team.id };
  const entries = penaltyLog.filter((p) => (target.kind === "player" ? p.player_id === target.player.id : p.team_id === target.team.id));
  const barName = (id: string | null) => bars.find((b) => b.id === id)?.name;

  function add(input: { penaltyTypeId?: string; label?: string; strokes?: number; note?: string }, display: string) {
    submit({ action: "addPenalty", id: newId(), barId: bar?.id ?? null, ...targetIds, ...input });
    toast(`${display} für ${name}`);
  }

  return (
    <Sheet open onClose={onClose} title={`Strafen & Boni · ${name}`}>
      {penaltyTypes.length > 0 && (
        <div className="grid grid-cols-2 gap-2">
          {penaltyTypes.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => add({ penaltyTypeId: t.id, note: note.trim() }, `${t.name} ${formatStrokesDelta(t.strokes)}`)}
              className="flex min-h-14 items-center justify-between gap-2 rounded-2xl bg-surface-2 px-3.5 text-left text-sm font-semibold active:bg-line"
            >
              <span className="line-clamp-2">{t.name}</span>
              <span className={cx("tabular inline-flex h-8 min-w-11 items-center justify-center rounded-xl text-[15px] font-black", t.strokes < 0 ? "bg-accent text-accent-ink" : "bg-hot text-white")}>
                {formatStrokesDelta(t.strokes)}
              </span>
            </button>
          ))}
        </div>
      )}

      <details className="mt-4 rounded-xl border border-line px-4 py-1">
        <summary className="flex min-h-12 cursor-pointer items-center text-sm text-muted">Eigene Strafe / Notiz</summary>
        <div className="space-y-4 pb-4 pt-2">
          <Field label="Notiz (wird auch an Katalog-Strafen gehängt)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} />
          <Field label="Bezeichnung" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={60} placeholder="z. B. Sonderregel" />
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted">Wert in Schlägen</span>
            <div className="flex items-center gap-2">
              <IconButton label="weniger" onClick={() => setValue((v) => (v - 1 === 0 ? -1 : Math.max(-10, v - 1)))} className="border border-line">
                −
              </IconButton>
              <span className="tabular w-10 text-center text-xl">{formatStrokesDelta(value)}</span>
              <IconButton label="mehr" onClick={() => setValue((v) => (v + 1 === 0 ? 1 : Math.min(10, v + 1)))} className="border border-line">
                +
              </IconButton>
            </div>
          </div>
          <Button
            block
            disabled={!label.trim()}
            onClick={() => {
              add({ label: label.trim(), strokes: value, note: note.trim() }, `${label.trim()} ${formatStrokesDelta(value)}`);
              setLabel("");
            }}
          >
            <PlusIcon size={18} /> Eintragen
          </Button>
        </div>
      </details>

      <p className="mb-2 mt-6 text-[13px] text-muted">Bisher</p>
      {entries.length === 0 ? (
        <p className="text-sm text-faint">Noch keine Einträge.</p>
      ) : (
        <ul className="divide-y divide-line rounded-xl border border-line">
          {entries.map((p) => (
            <li key={p.id} className="flex items-center gap-3 pl-4">
              <span className={cx("tabular w-8 font-black", p.strokes < 0 ? "text-brand" : "text-danger")}>{formatStrokesDelta(p.strokes)}</span>
              <span className="min-w-0 flex-1 py-2.5">
                <span className="block truncate text-sm">{p.label}</span>
                <span className="block truncate text-xs text-faint">
                  {timeOf(p.created_at)}
                  {barName(p.bar_id) && ` · ${barName(p.bar_id)}`}
                  {p.note && ` · ${p.note}`}
                </span>
              </span>
              <IconButton label={`${p.label} entfernen`} onClick={() => submit({ action: "deletePenalty", penaltyId: p.id })}>
                <CloseIcon size={18} />
              </IconButton>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  );
}

// ---------------------------------------------------------------------------
// Admin input: one bar at a time, big steppers per player
// ---------------------------------------------------------------------------

function SyncLine() {
  const { queue, live } = useEvent();
  const n = queue.pending.length;
  return (
    <p className={cx("mb-4 flex items-center gap-2 text-xs font-semibold", n ? "text-text" : "text-muted")} aria-live="polite">
      <span className={cx("size-2 rounded-full", n ? "animate-pulse bg-accent ring-2 ring-text/20" : "bg-[#1baf7a]")} />
      {n === 0
        ? "Alle Einträge synchronisiert"
        : queue.offline || live === "offline"
          ? `${n} ausstehend – wird gesendet, sobald wieder Empfang da ist`
          : `${n} ausstehend – wird gesendet…`}
    </p>
  );
}

function ScoreInput() {
  const snap = useSnapshot();
  const { submit } = useEvent();
  const { bars, players, teams, scores, penaltyLog, event } = snap;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [target, setTarget] = useState<Target | null>(null);

  const bar = bars.find((b) => b.id === selectedId) ?? bars.find((b) => b.id === event.current_bar_id) ?? bars[0] ?? null;
  const chipsRef = useRef<HTMLDivElement>(null);
  const barId = bar?.id;
  useEffect(() => {
    chipsRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
  }, [barId]);
  if (!bar) return <Empty>Lege zuerst im Admin-Bereich die Bars an.</Empty>;
  if (players.length === 0) return <Empty>Noch keine Spieler.</Empty>;

  const idx = bars.indexOf(bar);
  const next = bars[idx + 1] ?? null;
  const strokesOf = (playerId: string) => scores.find((s) => s.bar_id === bar.id && s.player_id === playerId)?.strokes ?? null;
  const showTeams = teams.length > 0;
  const groups: { team: TeamRow | null; members: PlayerRow[] }[] = showTeams
    ? [
        ...teams.map((t) => ({ team: t, members: players.filter((p) => p.team_id === t.id) })),
        { team: null, members: players.filter((p) => !p.team_id || !teams.some((t) => t.id === p.team_id)) },
      ].filter((g) => g.members.length > 0 || g.team)
    : [{ team: null, members: players }];

  return (
    <div>
      <div ref={chipsRef} className="-mx-5 mb-4 flex gap-2 overflow-x-auto px-5 pb-1 no-scrollbar" role="tablist" aria-label="Bar wählen">
        {bars.map((b, i) => (
          <button
            key={b.id}
            type="button"
            role="tab"
            aria-selected={b.id === bar.id}
            onClick={() => setSelectedId(b.id)}
            className={cx(
              "flex min-h-12 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-semibold transition-colors",
              b.id === bar.id ? "bg-text text-white [&>span:first-child]:text-accent" : "bg-surface text-muted shadow-[var(--shadow-card)]",
            )}
          >
            <span className={cx("tabular font-black", b.id === event.current_bar_id ? "text-text" : "text-faint")}>{i + 1}</span>
            <span className="max-w-28 truncate">{b.name}</span>
          </button>
        ))}
      </div>

      <Card className={cx("mb-3 p-4", bar.id === event.current_bar_id && "ring-2 ring-accent")}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs text-muted">
              Loch {idx + 1} von {bars.length}
              {bar.id === event.current_bar_id && <span className="text-brand"> · aktuell</span>}
            </p>
            <p className="truncate font-display text-[22px] font-extrabold tracking-tight">{bar.name}</p>
            {bar.drink && <p className="text-sm text-muted">{bar.drink}</p>}
          </div>
          <div className="text-right">
            <p className="text-xs text-muted">Par</p>
            <p className="tabular text-[34px] font-black leading-none">{bar.par}</p>
          </div>
        </div>
      </Card>

      <SyncLine />

      {groups.map(({ team, members }) => (
        <section key={team?.id ?? "none"} className="mb-5">
          {showTeams && (
            <div className="mb-2 flex items-center justify-between">
              <p className="text-[13px] text-muted">
                <span className="mr-2 inline-block size-2.5 rounded-full align-middle" style={{ background: team ? teamHex(team.color) : "var(--color-faint)" }} />
                <span className="font-display text-[15px] font-extrabold text-text">{team?.name ?? "Ohne Team"}</span>
              </p>
              {team && (
                <button type="button" onClick={() => setTarget({ kind: "team", team })} className="min-h-10 px-1 text-xs text-muted active:text-text">
                  Team-Strafe/Bonus
                </button>
              )}
            </div>
          )}
          {members.length === 0 ? (
            <p className="text-sm text-faint">Keine Spieler.</p>
          ) : (
            <Card className="divide-y divide-line">
              {members.map((p) => {
                const value = strokesOf(p.id);
                const pens = penaltyLog.filter((x) => x.player_id === p.id && x.bar_id === bar.id);
                const net = pens.reduce((s, x) => s + x.strokes, 0);
                return (
                  <div key={p.id} className="flex items-center gap-3 py-2.5 pl-3 pr-2">
                    <button
                      type="button"
                      onClick={() => setTarget({ kind: "player", player: p })}
                      className="flex min-h-12 min-w-0 flex-1 items-center gap-3 text-left"
                      aria-label={`${p.name}: Strafen und Boni`}
                    >
                      <Avatar name={p.name} color={teams.find((t) => t.id === p.team_id)?.color} size={36} />
                      <span className="min-w-0">
                        <span className="block truncate text-[15px]">{p.name}</span>
                        <span className="block truncate text-xs text-muted">
                          {value !== null ? holeLabel(value, bar.par) : "Strafe/Bonus"}
                          {net !== 0 && <span className={net < 0 ? "text-brand" : "text-text"}> · {formatStrokesDelta(net)}</span>}
                        </span>
                      </span>
                    </button>
                    <Stepper
                      label={`Schläge ${p.name}`}
                      value={value}
                      onChange={(v) => submit({ action: "setScore", barId: bar.id, playerId: p.id, strokes: v })}
                    />
                  </div>
                );
              })}
            </Card>
          )}
        </section>
      ))}

      <p className="mb-4 text-xs text-faint">Tippe auf einen Namen für Strafen & Boni.</p>

      {next && (
        <Button
          variant="primary"
          block
          onClick={() => {
            submit({ action: "setCurrentBar", barId: next.id });
            setSelectedId(next.id);
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
        >
          Weiter zu Loch {idx + 2}: {next.name} <ChevronRightIcon size={18} />
        </Button>
      )}

      {target && <PenaltySheet target={target} bar={bar} onClose={() => setTarget(null)} />}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Read-only scorecard grid (everyone)
// ---------------------------------------------------------------------------

function ScoreGrid() {
  const { bars, players, teams, scores, event } = useSnapshot();
  const { standings, meId } = useEvent();
  if (bars.length === 0 || players.length === 0) return <Empty>Sobald Bars und Spieler feststehen, erscheint hier die Scorekarte.</Empty>;

  const teamOrder = new Map(teams.map((t, i) => [t.id, i]));
  const columns = [...players].sort(
    (a, b) =>
      (teamOrder.get(a.team_id ?? "") ?? 999) - (teamOrder.get(b.team_id ?? "") ?? 999) || a.name.localeCompare(b.name, "de"),
  );
  const byPlayer = new Map(standings.players.map((s) => [s.player.id, s]));
  const cell = (barId: string, playerId: string) => scores.find((s) => s.bar_id === barId && s.player_id === playerId)?.strokes;
  const teamOf = (id: string | null) => teams.find((t) => t.id === id);

  return (
    <div className="-mx-5 overflow-x-auto px-5 pb-2 no-scrollbar">
      <table className="w-max min-w-full border-separate border-spacing-0 text-sm">
        <thead>
          <tr>
            <th className="sticky left-0 z-10 bg-bg pb-3 pr-3 text-left align-bottom text-xs font-normal text-muted">Loch · Par</th>
            {columns.map((p) => (
              <th key={p.id} scope="col" className={cx("w-14 px-1 pb-3 align-bottom font-semibold", p.id === meId ? "text-text" : "text-muted")}>
                <div className="flex flex-col items-center gap-1">
                  <Avatar name={p.name} color={teamOf(p.team_id)?.color} size={30} ring={p.id === meId} />
                  <span className="max-w-14 truncate text-[11px]">{p.name}</span>
                </div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {bars.map((b, i) => {
            const current = b.id === event.current_bar_id;
            return (
              <tr key={b.id}>
                <th
                  scope="row"
                  className={cx(
                    "sticky left-0 z-10 max-w-36 border-t border-line bg-bg py-2.5 pr-3 text-left font-normal",
                    current && "font-bold",
                  )}
                >
                  <span className="tabular mr-2 text-faint">{i + 1}</span>
                  <span className="inline-block max-w-24 truncate align-bottom">{b.name}</span>
                  <span className="tabular ml-2 text-xs text-muted">{b.par}</span>
                </th>
                {columns.map((p) => {
                  const v = cell(b.id, p.id);
                  const d = v === undefined ? null : v - b.par;
                  return (
                    <td
                      key={p.id}
                      className={cx(
                        "tabular border-t border-line text-center text-base",
                        current && "bg-accent-soft",
                        d === null ? "text-faint" : d < 0 ? "font-black text-brand" : d === 0 ? "font-semibold text-text" : "font-semibold text-danger",
                      )}
                      aria-label={v === undefined ? "kein Score" : `${v} Schläge`}
                    >
                      {v ?? "·"}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          {[
            { label: "Strafen", render: (id: string) => {
              const s = byPlayer.get(id);
              const net = s ? s.penalties - s.bonuses : 0;
              return net === 0 ? "·" : formatStrokesDelta(net);
            } },
            { label: "Gesamt", render: (id: string) => String(byPlayer.get(id)?.total ?? 0), strong: true },
            { label: "± Par", render: (id: string) => formatToPar(byPlayer.get(id)?.toPar ?? 0), strong: true },
          ].map((row) => (
            <tr key={row.label}>
              <th scope="row" className="sticky left-0 z-10 border-t border-line-strong bg-bg py-2.5 pr-3 text-left text-xs font-normal text-muted">
                {row.label}
              </th>
              {columns.map((p) => (
                <td key={p.id} className={cx("tabular border-t border-line-strong text-center", row.strong ? "text-base font-semibold" : "text-muted")}>
                  {row.render(p.id)}
                </td>
              ))}
            </tr>
          ))}
        </tfoot>
      </table>
    </div>
  );
}

export function ScorecardView() {
  const { admin, snapshot } = useEvent();
  const [mode, setMode] = useState<"input" | "grid">("input");
  const finished = snapshot?.event.status === "finished";
  const canEdit = !!admin && !finished;

  return (
    <div>
      <PageTitle eyebrow={canEdit ? "Admin" : "Nur lesen"}>Scorecard</PageTitle>
      {canEdit && (
        <div className="mb-5">
          <Segmented
            label="Ansicht"
            value={mode}
            onChange={setMode}
            options={[
              { value: "input", label: "Eintragen" },
              { value: "grid", label: "Karte" },
            ]}
          />
        </div>
      )}
      {canEdit && mode === "input" ? <ScoreInput /> : <ScoreGrid />}
    </div>
  );
}
