"use client";

import { useState } from "react";
import { formatStrokesDelta, newId, timeOf } from "@/lib/format";
import { NOT_PLAYING } from "@/lib/standings";
import type { BarRow, PlayerRow, TeamRow } from "@/lib/types";
import { useEvent, useSnapshot } from "./event-provider";
import { CloseIcon } from "./icons";
import { Button, Field, IconButton, Sheet, cx, useToast } from "./ui";

// ---------------------------------------------------------------------------
// "Not playing": skip a bar or sit out the rest of the night
// ---------------------------------------------------------------------------

function NotPlaying({ player, bar }: { player: PlayerRow; bar: BarRow }) {
  const { bars, scores } = useSnapshot();
  const { submit } = useEvent();
  const toast = useToast();
  const scoreAt = (barId: string) => scores.find((s) => s.bar_id === barId && s.player_id === player.id)?.strokes ?? null;
  const set = (barId: string, strokes: number | null) => submit({ action: "setScore", barId, playerId: player.id, strokes });
  const fromHere = bars.slice(bars.indexOf(bar));
  const isOut = scoreAt(bar.id) === NOT_PLAYING;
  const canLeave = fromHere.some((b) => scoreAt(b.id) === null);
  const canReturn = fromHere.some((b) => scoreAt(b.id) === NOT_PLAYING);

  return (
    <div className="mb-6">
      <div className="grid grid-cols-2 gap-2">
        <Button
          onClick={() => {
            set(bar.id, isOut ? null : NOT_PLAYING);
            toast(isOut ? `${player.name} plays ${bar.name}` : `${player.name} skips ${bar.name}`);
          }}
        >
          {isOut ? "Play this bar" : "Skip this bar"}
        </Button>
        {canLeave || !canReturn ? (
          <Button
            disabled={!canLeave}
            onClick={() => {
              // Only fills gaps: a score already entered for this bar stays.
              for (const b of fromHere) if (scoreAt(b.id) === null) set(b.id, NOT_PLAYING);
              toast(`${player.name} skips the rest`);
            }}
          >
            Skip the rest
          </Button>
        ) : (
          <Button
            onClick={() => {
              for (const b of fromHere) if (scoreAt(b.id) === NOT_PLAYING) set(b.id, null);
              toast(`${player.name} is back in`);
            }}
          >
            Back in
          </Button>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Penalties & bonuses sheet
// ---------------------------------------------------------------------------

export type Target = { kind: "player"; player: PlayerRow } | { kind: "team"; team: TeamRow };

/** Everything about one player or team at a bar. `entry` adds skipping bars (score entry only). */
export function PenaltySheet({ target, bar, entry, onClose }: { target: Target; bar: BarRow | null; entry?: boolean; onClose: () => void }) {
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
    toast(`${display} for ${name}`);
  }

  return (
    <Sheet open onClose={onClose} title={name}>
      {entry && target.kind === "player" && bar && <NotPlaying player={target.player} bar={bar} />}
      {penaltyTypes.length > 0 && (
        <div className="grid grid-cols-2 gap-2">
          {penaltyTypes.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => add({ penaltyTypeId: t.id }, `${t.name} ${formatStrokesDelta(t.strokes)}`)}
              className="flex min-h-14 items-center justify-between gap-2 rounded-2xl bg-surface-2 px-3.5 text-left text-sm font-semibold active:bg-line"
            >
              <span className="line-clamp-2">{t.name}</span>
              <span
                className={cx(
                  "tabular text-[17px] font-bold",
                  t.strokes < 0 ? "text-brand" : "text-danger",
                )}
              >
                {formatStrokesDelta(t.strokes)}
              </span>
            </button>
          ))}
        </div>
      )}

      <details className="mt-2 rounded-2xl bg-surface-2 px-3.5">
        <summary className="flex min-h-12 cursor-pointer items-center text-sm font-semibold">Other…</summary>
        <div className="space-y-4 pb-4 pt-2">
          <Field label="Name" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={60} />
          <Field label="Note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} />
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted">Sips</span>
            <div className="flex items-center gap-2">
              <IconButton label="Less" onClick={() => setValue((v) => (v - 1 === 0 ? -1 : Math.max(-10, v - 1)))} className="bg-surface">
                −
              </IconButton>
              <span className="tabular w-10 text-center text-xl font-bold">{formatStrokesDelta(value)}</span>
              <IconButton label="More" onClick={() => setValue((v) => (v + 1 === 0 ? 1 : Math.min(10, v + 1)))} className="bg-surface">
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
              setNote("");
            }}
          >
            Add
          </Button>
        </div>
      </details>

      {entries.length > 0 && (
        <ul className="mt-6 divide-y divide-line border-y border-line">
          {entries.map((p) => (
            <li key={p.id} className="flex items-center gap-3">
              <span className={cx("tabular w-8 font-bold", p.strokes < 0 ? "text-brand" : "text-danger")}>{formatStrokesDelta(p.strokes)}</span>
              <span className="min-w-0 flex-1 py-2.5">
                <span className="block truncate text-sm font-semibold">{p.label}</span>
                <span className="block truncate text-xs text-muted">
                  {timeOf(p.created_at)}
                  {barName(p.bar_id) && ` · ${barName(p.bar_id)}`}
                  {p.note && ` · ${p.note}`}
                </span>
              </span>
              <IconButton label={`Remove ${p.label}`} onClick={() => submit({ action: "deletePenalty", penaltyId: p.id })}>
                <CloseIcon size={18} />
              </IconButton>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  );
}
