"use client";

import { useState } from "react";
import type { PlayerRow, TeamRow } from "@/lib/types";
import { useEvent, useSnapshot } from "../event-provider";
import { EditIcon, PlusIcon, ShuffleIcon } from "../icons";
import { Avatar, Button, Card, Empty, Field, IconButton, SectionTitle, Sheet, TeamTag, cx, initials } from "../ui";

function PlayerSheet({ player, teams, onClose }: { player: PlayerRow | "new" | null; teams: TeamRow[]; onClose: () => void }) {
  const { runAdmin } = useEvent();
  const editing = player && player !== "new" ? player : null;
  const [name, setName] = useState(editing?.name ?? "");
  const [emoji, setEmoji] = useState(editing?.emoji ?? "");
  const [teamId, setTeamId] = useState<string | null>(editing?.team_id ?? null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  async function save() {
    setBusy(true);
    try {
      if (editing) {
        await runAdmin({ action: "updatePlayer", playerId: editing.id, name: name.trim(), emoji: emoji.trim(), teamId });
      } else {
        await runAdmin({ action: "createPlayer", name: name.trim(), emoji: emoji.trim(), teamId });
      }
      onClose();
    } catch {
      setBusy(false);
    }
  }

  return (
    <Sheet open={player !== null} onClose={onClose} title={editing ? "Spieler bearbeiten" : "Spieler hinzufügen"}>
      <div className="space-y-5">
        <Field label="Name" value={name} onChange={(e) => setName(e.target.value)} maxLength={30} autoFocus={!editing} />
        <Field label="Emoji (optional)" value={emoji} onChange={(e) => setEmoji(e.target.value)} maxLength={8} placeholder="🍺" />
        {teams.length > 0 && (
          <div>
            <p className="mb-2 text-[13px] text-muted">Team</p>
            <div className="flex flex-wrap gap-2">
              {[{ id: null, name: "Kein Team" } as { id: string | null; name: string }, ...teams].map((t) => (
                <button
                  key={t.id ?? "none"}
                  type="button"
                  onClick={() => setTeamId(t.id)}
                  aria-pressed={teamId === t.id}
                  className={cx(
                    "min-h-11 rounded-xl border px-3.5 text-sm",
                    teamId === t.id ? "border-accent/70 bg-accent-soft text-text" : "border-line bg-surface-2 text-muted",
                  )}
                >
                  {t.id && <span className="tabular mr-1.5 text-xs text-faint">{initials(t.name)}</span>}
                  {t.name}
                </button>
              ))}
            </div>
          </div>
        )}
        <Button variant="primary" block disabled={busy || !name.trim()} onClick={save}>
          Speichern
        </Button>
        {editing &&
          (confirmDelete ? (
            <div className="rounded-xl border border-danger/30 p-4">
              <p className="text-sm text-muted">Spieler inklusive Scores und Strafen löschen?</p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Button onClick={() => setConfirmDelete(false)}>Abbrechen</Button>
                <Button
                  variant="danger"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await runAdmin({ action: "deletePlayer", playerId: editing.id });
                      onClose();
                    } catch {
                      setBusy(false);
                    }
                  }}
                >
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

function TeamSheet({ team, onClose }: { team: TeamRow | "new" | null; onClose: () => void }) {
  const { runAdmin } = useEvent();
  const editing = team && team !== "new" ? team : null;
  const [name, setName] = useState(editing?.name ?? "");
  const [busy, setBusy] = useState(false);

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
    <Sheet open={team !== null} onClose={onClose} title={editing ? "Team bearbeiten" : "Team anlegen"}>
      <div className="space-y-4">
        <Field label="Teamname" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoFocus={!editing} />
        <p className="text-xs text-faint">
          Teams werden über ihre Initialen unterschieden: <span className="tabular text-muted">{initials(name || "?")}</span>
        </p>
        <Button
          variant="primary"
          block
          disabled={busy || !name.trim()}
          onClick={() =>
            run(() =>
              editing
                ? runAdmin({ action: "updateTeam", teamId: editing.id, name: name.trim() })
                : runAdmin({ action: "createTeam", name: name.trim() }),
            )
          }
        >
          Speichern
        </Button>
        {editing && (
          <Button variant="ghost" block disabled={busy} onClick={() => run(() => runAdmin({ action: "deleteTeam", teamId: editing.id }))}>
            Team löschen (Spieler bleiben)
          </Button>
        )}
      </div>
    </Sheet>
  );
}

export function PlayersSection() {
  const { players, teams, event } = useSnapshot();
  const { runAdmin } = useEvent();
  const [editPlayer, setEditPlayer] = useState<PlayerRow | "new" | null>(null);
  const [editTeam, setEditTeam] = useState<TeamRow | "new" | null>(null);
  const [drawing, setDrawing] = useState(false);
  const teamsById = new Map(teams.map((t) => [t.id, t]));
  const showTeams = event.mode !== "solo";

  return (
    <div>
      <SectionTitle
        action={
          <Button variant="ghost" className="-mr-3 min-h-10" onClick={() => setEditPlayer("new")}>
            <PlusIcon size={18} /> Spieler
          </Button>
        }
      >
        Spieler · {players.length}
      </SectionTitle>
      {players.length === 0 ? (
        <Empty>Noch keine Spieler. Teile den Beitritts-Code oder trage Spieler selbst ein.</Empty>
      ) : (
        <Card className="divide-y divide-line">
          {players.map((p) => {
            const team = p.team_id ? teamsById.get(p.team_id) : null;
            return (
              <button key={p.id} type="button" onClick={() => setEditPlayer(p)} className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left active:bg-surface-2">
                <Avatar name={p.name} emoji={p.emoji} size={34} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{p.name}</span>
                  {showTeams && team && <TeamTag name={team.name} />}
                </span>
                <EditIcon size={18} className="text-faint" />
              </button>
            );
          })}
        </Card>
      )}

      {showTeams && (
        <>
          <SectionTitle
            action={
              <Button variant="ghost" className="-mr-3 min-h-10" onClick={() => setEditTeam("new")}>
                <PlusIcon size={18} /> Team
              </Button>
            }
          >
            Teams · {teams.length}
          </SectionTitle>
          {teams.length === 0 ? (
            <Empty>Noch keine Teams.</Empty>
          ) : (
            <Card className="divide-y divide-line">
              {teams.map((t) => {
                const count = players.filter((p) => p.team_id === t.id).length;
                return (
                  <div key={t.id} className="flex min-h-14 items-center gap-3 pl-4">
                    <span className="tabular inline-flex size-9 items-center justify-center rounded-full border border-line text-xs text-muted">
                      {initials(t.name)}
                    </span>
                    <span className="flex-1 truncate">{t.name}</span>
                    <span className="tabular text-sm text-muted">{count}</span>
                    <IconButton label={`${t.name} bearbeiten`} onClick={() => setEditTeam(t)}>
                      <EditIcon size={18} />
                    </IconButton>
                  </div>
                );
              })}
            </Card>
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
              <ShuffleIcon size={18} /> Teams zufällig auslosen
            </Button>
          )}
        </>
      )}

      {editPlayer !== null && <PlayerSheet player={editPlayer} teams={showTeams ? teams : []} onClose={() => setEditPlayer(null)} />}
      {editTeam !== null && <TeamSheet team={editTeam} onClose={() => setEditTeam(null)} />}
    </div>
  );
}
