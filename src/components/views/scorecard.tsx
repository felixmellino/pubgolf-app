"use client";

import { formatScore } from "@/lib/standings";
import { teamHex } from "@/lib/teams";
import type { PlayerRow, TeamRow } from "@/lib/types";
import { useEvent, useSnapshot } from "../event-provider";
import { Avatar, Card, Empty, PageTitle, cx } from "../ui";

/**
 * Read-only scorecard. Rows = players grouped by team, columns = bars.
 * With up to ~8 bars it fits a phone without sideways scrolling; beyond that
 * the table scrolls inside its card while the name column stays pinned
 * (opaque, above the scrolling cells) so nothing slides underneath it.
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
  const stickyCell = "sticky left-0 z-20 bg-surface";

  return (
    <div>
      <PageTitle>Scorecard</PageTitle>
      <Card className="overflow-hidden">
        <div className="overflow-x-auto no-scrollbar">
          <table className="w-full min-w-max border-collapse text-sm">
            <thead>
              <tr className="border-b border-line">
                <th className={cx(stickyCell, "w-[7.5rem] min-w-[7.5rem] py-2.5 pl-4 pr-2 text-left text-xs font-medium text-muted")}>Player</th>
                {bars.map((b, i) => (
                  <th
                    key={b.id}
                    scope="col"
                    title={b.name}
                    className={cx("w-8 min-w-8 px-0.5 py-2.5 text-center text-xs font-medium", i === currentIdx ? "text-text" : "text-muted")}
                  >
                    <span className={cx("tabular inline-flex size-6 items-center justify-center rounded-full", i === currentIdx && "bg-accent text-accent-ink")}>
                      {i + 1}
                    </span>
                  </th>
                ))}
                <th className="w-11 min-w-11 py-2.5 pl-1 pr-4 text-right text-xs font-medium text-muted">Total</th>
              </tr>
            </thead>
            {groups.map(({ team, members }) => (
              <tbody key={team?.id ?? "none"} className="border-b border-line last:border-b-0">
                <tr className="bg-surface-2/60">
                  <th colSpan={1} className={cx(stickyCell, "bg-[#f7f8f5] py-1.5 pl-4 pr-2 text-left text-xs font-semibold")}>
                    <span className="inline-flex max-w-full items-center gap-1.5">
                      <span className="size-2 shrink-0 rounded-full" style={{ background: team ? teamHex(team.color) : "var(--color-faint)" }} />
                      <span className="truncate">{team?.name ?? "No team"}</span>
                    </span>
                  </th>
                  <td colSpan={bars.length} className="bg-[#f7f8f5]" />
                  <td className="tabular bg-[#f7f8f5] py-1.5 pl-1 pr-4 text-right text-xs font-semibold">{team ? formatScore(byTeam.get(team.id)?.total ?? 0) : ""}</td>
                </tr>
                {sort(members).map((p) => {
                  const s = byPlayer.get(p.id);
                  const pens = s ? s.penalties - s.bonuses : 0;
                  return (
                    <tr key={p.id} className={cx(p.id === meId && "bg-accent-soft")}>
                      <th scope="row" className={cx(stickyCell, "py-2 pl-4 pr-2 text-left font-normal", p.id === meId && "bg-accent-soft")}>
                        <span className="flex min-w-0 items-center gap-2">
                          <Avatar name={p.name} color={team?.color} size={22} />
                          <span className={cx("truncate", p.id === meId && "font-semibold")}>{p.name}</span>
                        </span>
                      </th>
                      {bars.map((b) => {
                        const v = cell(b.id, p.id);
                        return (
                          <td key={b.id} className={cx("tabular px-0.5 py-2 text-center", !v ? "text-faint" : "text-text")}>
                            {v === 0 ? "–" : (v ?? "·")}
                          </td>
                        );
                      })}
                      <td className="tabular py-2 pl-1 pr-4 text-right font-semibold">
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
