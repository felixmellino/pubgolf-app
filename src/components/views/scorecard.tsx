"use client";

import { formatScore } from "@/lib/standings";
import { teamHex } from "@/lib/teams";
import type { PlayerRow, TeamRow } from "@/lib/types";
import { useEvent, useSnapshot } from "../event-provider";
import { Avatar, Card, Empty, PageTitle, cx } from "../ui";

/**
 * Read-only scorecard. Rows = players grouped by team, columns = bars.
 * Up to 9 bars fit a phone without sideways scrolling (tighter from 7 bars on);
 * beyond that the bars scroll while the name and Total columns stay pinned
 * (opaque, above the scrolling cells) so nothing slides underneath them.
 */
export function ScorecardView() {
  const { bars, players, teams, scores, event } = useSnapshot();
  const { standings, meId } = useEvent();

  if (bars.length === 0 || players.length === 0) {
    return (
      <div>
        <PageTitle>Scorecard</PageTitle>
        <Empty>The scorecard appears here once bars and players are set.</Empty>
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
  const nameCell = compact ? "pl-3 pr-1" : "pl-4 pr-2";
  const totalCell = compact ? "pl-0.5 pr-3" : "pl-1 pr-4";

  return (
    <div>
      <PageTitle>Scorecard</PageTitle>
      <Card className="overflow-hidden">
        <div className="overflow-x-auto no-scrollbar">
          <table className="w-full min-w-max border-collapse text-sm">
            <thead>
              <tr className="border-b border-line">
                <th className={cx(stickyCell, "bg-surface", compact ? "w-[5.25rem] min-w-[5.25rem]" : "w-[7.5rem] min-w-[7.5rem]", nameCell, "py-2.5 text-left text-xs font-medium text-muted")}>Player</th>
                {bars.map((b, i) => (
                  <th
                    key={b.id}
                    scope="col"
                    title={b.name}
                    className={cx(compact ? "w-[22px] min-w-[22px]" : "w-8 min-w-8 px-0.5", "py-2.5 text-center text-xs font-medium", i === currentIdx ? "text-text" : "text-muted")}
                  >
                    <span className={cx("tabular inline-flex items-center justify-center rounded-full", compact ? "size-5" : "size-6", i === currentIdx && "bg-accent text-accent-ink")}>
                      {i + 1}
                    </span>
                  </th>
                ))}
                <th className={cx(stickyTotal, totalCell, "bg-surface w-11 min-w-11 py-2.5 text-right text-xs font-medium text-muted")}>Total</th>
              </tr>
            </thead>
            {groups.map(({ team, members }) => (
              <tbody key={team?.id ?? "none"} className="border-b border-line last:border-b-0">
                <tr className="bg-surface-2/60">
                  <th colSpan={bars.length + 1} className={cx(nameCell, "bg-[#f7f8f5] py-1.5 text-left text-xs font-semibold")}>
                    <span className={cx("sticky inline-flex max-w-full items-center gap-1.5", compact ? "left-3" : "left-4")}>
                      <span className="size-2 shrink-0 rounded-full" style={{ background: team ? teamHex(team.color) : "var(--color-faint)" }} />
                      <span className="truncate">{team?.name ?? "No team"}</span>
                    </span>
                  </th>
                  <td className={cx("tabular sticky right-0 z-20 bg-[#f7f8f5] py-1.5 text-right text-xs font-semibold", totalCell)}>{team ? formatScore(byTeam.get(team.id)?.total ?? 0) : ""}</td>
                </tr>
                {sort(members).map((p) => {
                  const s = byPlayer.get(p.id);
                  const pens = s ? s.penalties - s.bonuses : 0;
                  return (
                    <tr key={p.id} className={cx(p.id === meId && "bg-accent-soft")}>
                      <th scope="row" className={cx(stickyCell, nameCell, "py-2 text-left font-normal", p.id === meId ? "bg-accent-soft" : "bg-surface")}>
                        <span className="flex min-w-0 items-center gap-2">
                          {!compact && <Avatar name={p.name} color={team?.color} size={22} />}
                          <span className={cx("truncate", p.id === meId && "font-semibold")}>{p.name}</span>
                        </span>
                      </th>
                      {bars.map((b) => {
                        const v = cell(b.id, p.id);
                        return (
                          <td key={b.id} className={cx("tabular py-2 text-center", !compact && "px-0.5", !v ? "text-faint" : "text-text")}>
                            {v === 0 ? "–" : (v ?? "·")}
                          </td>
                        );
                      })}
                      <td className={cx("tabular", stickyTotal, totalCell, "py-2 text-right font-semibold", p.id === meId ? "bg-accent-soft" : "bg-surface")}>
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
      </Card>
      <ol className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
        {bars.map((b, i) => (
          <li key={b.id} className={cx(i === currentIdx && "font-semibold text-text")}>
            <span className="tabular">{i + 1}</span> {b.name}
          </li>
        ))}
      </ol>
      <p className="mt-2 text-xs text-muted">Player totals include penalties (red). Team score = average per player, counting only bars with all scores in. – means not playing.</p>
    </div>
  );
}
