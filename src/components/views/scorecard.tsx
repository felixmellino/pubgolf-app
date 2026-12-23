"use client";

import Link from "next/link";
import { formatScore, openBars } from "@/lib/standings";
import { teamHex } from "@/lib/teams";
import type { PlayerRow, TeamRow } from "@/lib/types";
import { useEvent, useSnapshot } from "../event-provider";
import { OpenBarsNotice } from "../open-bars-notice";
import { Avatar, Empty, cx } from "../ui";

/**
 * Scorecard; the admin's cells link to score entry. Rows = players grouped by team, columns = bars.
 * Up to 9 bars fit a phone without sideways scrolling (tighter from 7 bars on);
 * beyond that the bars scroll while the name and Total columns stay pinned
 * (opaque, above the scrolling cells) so nothing slides underneath them.
 */
export function ScorecardView() {
  const snap = useSnapshot();
  const { bars, players, teams, scores, event } = snap;
  const { standings, meId, code, admin } = useEvent();

  if (bars.length === 0 || players.length === 0) {
    return (
      <div>
        <Empty>No bars or players yet</Empty>
      </div>
    );
  }

  const byPlayer = new Map(standings.players.map((s) => [s.player.id, s]));
  const byTeam = new Map(standings.teams.map((t) => [t.team.id, t]));
  const cell = (barId: string, playerId: string) => scores.find((s) => s.bar_id === barId && s.player_id === playerId)?.strokes;
  const groups: { team: TeamRow | null; members: PlayerRow[] }[] = [
    ...teams.map((t) => ({ team: t as TeamRow | null, members: players.filter((p) => p.team_id === t.id) })),
    { team: null, members: players.filter((p) => !p.team_id || !teams.some((t) => t.id === p.team_id)) },
  ].filter((g) => g.members.length > 0);
  const sort = (list: PlayerRow[]) => [...list].sort((a, b) => a.name.localeCompare(b.name, "en"));
  const currentIdx = bars.findIndex((b) => b.id === event.current_bar_id);

  // Sticky first column: opaque background + z-index, so scrolled cells pass *under* it.
  const stickyCell = "sticky left-0 z-20";
  const stickyTotal = "sticky right-0 z-20";
  const compact = bars.length > 6;
  // Few bars: names fit side by side. More: they stand upright.
  // The admin taps any score to correct it.
  const editable = !!admin && event.status !== "finished";
  const upright = bars.length > 3;
  // The current bar is naturally incomplete; only point out the ones already left behind.
  const gaps = event.status === "finished" ? [] : openBars(snap, event.current_bar_id).filter((o) => o.bar.id !== event.current_bar_id);
  const nameCell = compact ? "pl-4 pr-1" : "pl-4 pr-2";
  const totalCell = compact ? "pl-0.5 pr-4" : "pl-1 pr-4";

  return (
    <div>
      <div className="-mx-4 border-b border-line">
        <div className="overflow-x-auto no-scrollbar">
          <table className="w-full min-w-max border-collapse text-[15px]">
            <thead>
              <tr className="border-b border-line">
                <th className={cx(stickyCell, "bg-surface", compact ? "w-[5.5rem] min-w-[5.5rem]" : "w-[7.5rem] min-w-[7.5rem]", nameCell, "text-left")}><span className="sr-only">Player</span></th>
                {bars.map((b, i) => (
                  <th
                    key={b.id}
                    scope="col"
                    title={b.name}
                    className={cx(compact ? "w-[22px] min-w-[22px]" : "w-8 min-w-8 px-0.5", "h-px p-0 align-bottom text-xs font-semibold", i === currentIdx ? "text-brand" : "text-muted")}
                  >
                    <Link href={`/e/${code}/route#bar-${b.id}`} aria-label={b.name} className="flex h-full min-h-12 items-end justify-center py-2">
                      {upright ? (
                        <span className="max-h-32 rotate-180 truncate leading-none [writing-mode:vertical-rl]">{b.name}</span>
                      ) : (
                        <span className="line-clamp-2 max-w-20 break-words text-center leading-tight">{b.name}</span>
                      )}
                    </Link>
                  </th>
                ))}
                <th className={cx(stickyTotal, totalCell, "bg-surface w-11 min-w-11 pb-2 align-bottom text-right text-xs font-semibold text-muted")}>Total</th>
              </tr>
            </thead>
            {groups.map(({ team, members }) => (
              <tbody key={team?.id ?? "none"} className="border-b border-line last:border-b-0">
                <tr>
                  <th colSpan={bars.length + 1} className={cx(nameCell, "bg-surface-2 py-1.5 text-left text-xs font-semibold")}>
                    <span className="sticky left-4 inline-flex max-w-full items-center gap-1.5">
                      <span className="size-2 shrink-0 rounded-full" style={{ background: team ? teamHex(team.color) : "var(--color-faint)" }} />
                      <span className="truncate">{team?.name ?? "No team"}</span>
                    </span>
                  </th>
                  <td className={cx("tabular sticky right-0 z-20 bg-surface-2 py-1.5 text-right text-xs font-semibold", totalCell)}>{team ? formatScore(byTeam.get(team.id)?.total ?? 0) : ""}</td>
                </tr>
                {sort(members).map((p) => {
                  const s = byPlayer.get(p.id);
                  const pens = s ? s.penalties - s.bonuses : 0;
                  return (
                    <tr key={p.id} className={cx(p.id === meId && "bg-accent-soft")}>
                      <th scope="row" className={cx(stickyCell, nameCell, "py-2.5 text-left font-normal", p.id === meId ? "bg-accent-soft" : "bg-surface")}>
                        <span className="flex min-w-0 items-center gap-2">
                          {!compact && <Avatar name={p.name} color={team?.color} size={22} />}
                          <span className={cx("truncate", p.id === meId && "font-semibold")}>{p.name}</span>
                        </span>
                      </th>
                      {bars.map((b) => {
                        const v = cell(b.id, p.id);
                        return (
                          <td key={b.id} className={cx("tabular h-px p-0 text-center", !v ? "text-faint" : "text-text")}>
                            {editable ? (
                              <Link href={`/e/${code}/enter?bar=${b.id}`} aria-label={`Edit ${p.name}, ${b.name}`} className="flex h-full items-center justify-center py-2.5 active:bg-surface-2">
                                {v === 0 ? "–" : (v ?? "·")}
                              </Link>
                            ) : v === 0 ? (
                              "–"
                            ) : (
                              (v ?? "·")
                            )}
                          </td>
                        );
                      })}
                      <td className={cx("tabular", stickyTotal, totalCell, "py-2.5 text-right font-semibold", p.id === meId ? "bg-accent-soft" : "bg-surface")}>
                        {s?.total ?? 0}
                        {pens > 0 && <span className="ml-0.5 align-top text-[10px] font-medium text-danger">+{pens}</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            ))}
          </table>
        </div>
      </div>
      {admin && <OpenBarsNotice bars={gaps} code={code} className="mt-4" />}
    </div>
  );
}
