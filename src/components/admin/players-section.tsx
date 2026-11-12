"use client";

import { useState } from "react";
import { TEAM_COLORS, TEAM_COLOR_LABEL, nextTeamColor, teamHex, type TeamColor } from "@/lib/teams";
import type { PlayerRow, TeamRow } from "@/lib/types";
import { useEvent, useSnapshot } from "../event-provider";
import { CheckIcon, EditIcon, PlusIcon, ShuffleIcon } from "../icons";
import { Avatar, Button, Card, Empty, Field, SectionTitle, Sheet, cx } from "../ui";

// ---------------------------------------------------------------------------
// Team sheet: name, color and members picked straight from the player list
// ---------------------------------------------------------------------------

function TeamSheet({ team, onClose }: { team: TeamRow | "new"; onClose: () => void }) {
  const { players, teams } = useSnapshot();
  const { runAdmin } = useEvent();
  const editing = team !== "new" ? team : null;
  const [name, setName] = useState(editing?.name ?? "");
  const [color, setColor] = useState<TeamColor>(
    (editing?.color as TeamColor) ?? nextTeamColor(teams.map((t) => t.color)),
  );
  const [members, setMembers] = useState<Set<string>>(
    () => new Set(editing ? players.filter((p) => p.team_id === editing.id).map((p) => p.id) : []),
  );
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const teamsById = new Map(teams.map((t) => [t.id, t]));
  const sorted = [...players].sort((a, b) => a.name.localeCompare(b.name, "de"));

  function toggle(id: string) {
    setMembers((m) => {
      const next = new Set(m);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    try {
      await fn();
      onClose();
    } catch {
      setBusy(false);
    }
  }

  const playerIds = [...members];

  return (
    <Sheet open onClose={onClose} title={editing ? "Team bearbeiten" : "Neues Team"}>
      <div className="space-y-6">
        <Field label="Teamname" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="z. B. Birdie Boys" />

        <div>
          <p className="mb-2 text-[13px] font-medium text-muted">Farbe</p>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Teamfarbe">
            {TEAM_COLORS.map((c) => {
              const takenBy = teams.find((t) => t.color === c && t.id !== editing?.id);
              return (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={color === c}
                  aria-label={`${TEAM_COLOR_LABEL[c]}${takenBy ? ` (schon bei ${takenBy.name})` : ""}`}
                  onClick={() => setColor(c)}
                  className={cx(
                    "relative flex size-11 items-center justify-center rounded-full text-white transition-transform active:scale-95",
                    color === c && "ring-[3px] ring-text ring-offset-2",
                    takenBy && color !== c && "opacity-35",
                  )}
                  style={{ background: teamHex(c) }}
                >
                  {color === c && <CheckIcon size={20} />}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <p className="mb-2 text-[13px] font-medium text-muted">
            Spieler · <span className="tabular">{members.size}</span> ausgewählt
          </p>
          <div className="grid grid-cols-3 gap-2">
            {sorted.map((p) => {
              const selected = members.has(p.id);
              const other = p.team_id && p.team_id !== editing?.id ? teamsById.get(p.team_id) : null;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => toggle(p.id)}
                  aria-pressed={selected}
                  className={cx(
                    "flex min-h-[92px] flex-col items-center justify-center gap-1.5 rounded-2xl border-2 px-1 py-2 transition-colors",
                    selected ? "border-text bg-surface" : "border-transparent bg-surface-2",
                  )}
                >
                  <Avatar name={p.name} color={selected ? color : (other?.color ?? null)} size={40} />
                  <span className="w-full truncate text-center text-[13px] font-semibold">{p.name}</span>
                  <span className="w-full truncate text-center text-[10px] font-medium text-muted">
                    {selected && other ? `wechselt von ${other.name}` : other ? other.name : " "}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <Button
          variant="primary"
          block
          disabled={busy || !name.trim()}
          onClick={() =>
            run(() =>
              editing
                ? runAdmin({ action: "updateTeam", teamId: editing.id, name: name.trim(), color, playerIds })
                : runAdmin({ action: "createTeam", name: name.trim(), color, playerIds }),
            )
          }
        >
          {editing ? "Speichern" : "Team anlegen"}
        </Button>
        {editing &&
          (confirmDelete ? (
            <div className="rounded-2xl bg-hot-soft p-4">
              <p className="text-sm">Team löschen? Die Spieler bleiben erhalten und sind danach ohne Team.</p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Button onClick={() => setConfirmDelete(false)}>Abbrechen</Button>
                <Button variant="danger" disabled={busy} onClick={() => run(() => runAdmin({ action: "deleteTeam", teamId: editing.id }))}>
                  Löschen
                </Button>
              </div>
            </div>
          ) : (
            <Button variant="ghost" block onClick={() => setConfirmDelete(true)}>
              Team löschen
            </Button>
          ))}
      </div>
    </Sheet>
  );
}

// ---------------------------------------------------------------------------
// Player sheet: add extra players or rename
// ---------------------------------------------------------------------------

function PlayerSheet({ player, onClose }: { player: PlayerRow | "new"; onClose: () => void }) {
  const { teams } = useSnapshot();
  const { runAdmin } = useEvent();
  const editing = player !== "new" ? player : null;
  const [name, setName] = useState(editing?.name ?? "");
  const [teamId, setTeamId] = useState<string | null>(editing?.team_id ?? null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    try {
      await fn();
      onClose();
    } catch {
      setBusy(false);
    }
  }

  return (
    <Sheet open onClose={onClose} title={editing ? "Spieler bearbeiten" : "Spieler hinzufügen"}>
      <div className="space-y-5">
        <Field label="Name" value={name} onChange={(e) => setName(e.target.value)} maxLength={30} autoFocus={!editing} />
        {teams.length > 0 && (
          <div>
            <p className="mb-2 text-[13px] font-medium text-muted">Team</p>
            <div className="flex flex-wrap gap-2">
              {[{ id: null, name: "Kein Team", color: null } as { id: string | null; name: string; color: string | null }, ...teams].map((t) => (
                <button
                  key={t.id ?? "none"}
                  type="button"
                  onClick={() => setTeamId(t.id)}
                  aria-pressed={teamId === t.id}
                  className={cx(
                    "inline-flex min-h-11 items-center gap-2 rounded-full border-2 px-4 text-sm font-semibold",
                    teamId === t.id ? "border-text bg-surface" : "border-transparent bg-surface-2 text-muted",
                  )}
                >
                  {t.color && <span className="size-2.5 rounded-full" style={{ background: teamHex(t.color) }} />}
                  {t.name}
                </button>
              ))}
            </div>
          </div>
        )}
        <Button
          variant="primary"
          block
          disabled={busy || !name.trim()}
          onClick={() =>
            run(() =>
              editing
                ? runAdmin({ action: "updatePlayer", playerId: editing.id, name: name.trim(), teamId })
                : runAdmin({ action: "createPlayer", name: name.trim(), teamId }),
            )
          }
        >
          Speichern
        </Button>
        {editing &&
          (confirmDelete ? (
            <div className="rounded-2xl bg-hot-soft p-4">
              <p className="text-sm">Spieler inklusive Scores und Strafen löschen?</p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Button onClick={() => setConfirmDelete(false)}>Abbrechen</Button>
                <Button variant="danger" disabled={busy} onClick={() => run(() => runAdmin({ action: "deletePlayer", playerId: editing.id }))}>
                  Löschen
                </Button>
              </div>
            </div>
          ) : (
            <Button variant="ghost" block onClick={() => setConfirmDelete(true)}>
              Spieler löschen
            </Button>
          ))}
      </div>
    </Sheet>
  );
}

export function PlayersSection() {
  const { players, teams } = useSnapshot();
  const { runAdmin } = useEvent();
  const [editTeam, setEditTeam] = useState<TeamRow | "new" | null>(null);
  const [editPlayer, setEditPlayer] = useState<PlayerRow | "new" | null>(null);
  const [drawing, setDrawing] = useState(false);
  const teamsById = new Map(teams.map((t) => [t.id, t]));
  const withoutTeam = players.filter((p) => !p.team_id || !teamsById.has(p.team_id));
  const sizes = teams.map((t) => players.filter((p) => p.team_id === t.id).length);
  const uneven = teams.length > 1 && new Set(sizes).size > 1;

  return (
    <div>
      <SectionTitle
        action={
          <Button variant="dark" className="min-h-10 px-4 text-sm" onClick={() => setEditTeam("new")}>
            <PlusIcon size={18} /> Team
          </Button>
        }
      >
        Teams
      </SectionTitle>
      {teams.length === 0 ? (
        <Empty>Lege Teams an und wähle direkt die Spieler aus.</Empty>
      ) : (
        <div className="space-y-3">
          {teams.map((t) => {
            const members = players.filter((p) => p.team_id === t.id);
            return (
              <button key={t.id} type="button" onClick={() => setEditTeam(t)} className="block w-full text-left">
                <Card className="flex items-center gap-3 overflow-hidden p-4 active:bg-surface-2">
                  <span className="h-10 w-1.5 shrink-0 rounded-full" style={{ background: teamHex(t.color) }} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-display text-[16px] font-extrabold tracking-tight">{t.name}</p>
                    <div className="mt-1.5 flex -space-x-2">
                      {members.length === 0 ? (
                        <span className="text-xs text-muted">Noch keine Spieler</span>
                      ) : (
                        members.map((m) => <Avatar key={m.id} name={m.name} color={t.color} size={28} />)
                      )}
                    </div>
                  </div>
                  <span className="tabular text-sm font-bold text-muted">{members.length}</span>
                  <EditIcon size={18} className="text-faint" />
                </Card>
              </button>
            );
          })}
        </div>
      )}
      {uneven && (
        <p className="mt-3 rounded-2xl bg-hot-soft px-4 py-3 text-xs font-medium text-danger">
          Teams sind unterschiedlich groß ({sizes.join(" / ")}). Gezählt werden alle Schlucke eines Teams – größere Teams haben einen Nachteil.
        </p>
      )}
      {teams.length > 0 && players.length > 0 && (
        <Button
          block
          className="mt-3"
          disabled={drawing}
          onClick={async () => {
            setDrawing(true);
            try {
              await runAdmin({ action: "drawTeams" });
            } finally {
              setDrawing(false);
            }
          }}
        >
          <ShuffleIcon size={18} /> Alle zufällig verteilen
        </Button>
      )}

      <SectionTitle
        action={
          <Button variant="ghost" className="-mr-3 min-h-10" onClick={() => setEditPlayer("new")}>
            <PlusIcon size={18} /> Spieler
          </Button>
        }
      >
        Spieler · {players.length}
      </SectionTitle>
      {withoutTeam.length > 0 && teams.length > 0 && (
        <p className="mb-2 text-xs font-medium text-muted">Ohne Team: {withoutTeam.map((p) => p.name).join(", ")}</p>
      )}
      <Card className="divide-y divide-line">
        {players.map((p) => {
          const team = p.team_id ? teamsById.get(p.team_id) : null;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => setEditPlayer(p)}
              className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left active:bg-surface-2"
            >
              <Avatar name={p.name} color={team?.color} size={34} />
              <span className="min-w-0 flex-1 truncate font-medium">{p.name}</span>
              <span className="truncate text-xs text-muted">{team?.name ?? "–"}</span>
              <EditIcon size={16} className="text-faint" />
            </button>
          );
        })}
      </Card>

      {editTeam !== null && <TeamSheet team={editTeam} onClose={() => setEditTeam(null)} />}
      {editPlayer !== null && <PlayerSheet player={editPlayer} onClose={() => setEditPlayer(null)} />}
    </div>
  );
}
