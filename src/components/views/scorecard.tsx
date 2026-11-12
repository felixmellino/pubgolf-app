"use client";

import { formatStrokesDelta } from "@/lib/format";
import { formatToPar } from "@/lib/standings";
import { useEvent, useSnapshot } from "../event-provider";
import { Avatar, Empty, PageTitle, cx } from "../ui";

/** Read-only scorecard grid: rows = bars, columns = players grouped by team. */
function ScoreGrid() {
  const { bars, players, teams, scores, event } = useSnapshot();
  const { standings, meId } = useEvent();
  if (bars.length === 0 || players.length === 0) {
    return <Empty>The scorecard appears here once bars and players are set.</Empty>;
  }

  const teamOrder = new Map(teams.map((t, i) => [t.id, i]));
  const columns = [...players].sort(
    (a, b) => (teamOrder.get(a.team_id ?? "") ?? 999) - (teamOrder.get(b.team_id ?? "") ?? 999) || a.name.localeCompare(b.name, "en"),
  );
  const byPlayer = new Map(standings.players.map((s) => [s.player.id, s]));
  const cell = (barId: string, playerId: string) => scores.find((s) => s.bar_id === barId && s.player_id === playerId)?.strokes;
  const teamOf = (id: string | null) => teams.find((t) => t.id === id);

  return (
    <div className="-mx-5 overflow-x-auto px-5 pb-2 no-scrollbar">
      <table className="w-max min-w-full border-separate border-spacing-0 text-sm">
        <thead>
          <tr>
            <th className="sticky left-0 z-10 bg-bg pb-3 pr-3 text-left align-bottom text-xs font-medium text-muted">Hole · Par</th>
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
                  className={cx("sticky left-0 z-10 max-w-36 border-t border-line bg-bg py-2.5 pr-3 text-left font-normal", current && "font-bold")}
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
                      aria-label={v === undefined ? "no score" : `${v} sips`}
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
            {
              label: "Penalties",
              render: (id: string) => {
                const s = byPlayer.get(id);
                const net = s ? s.penalties - s.bonuses : 0;
                return net === 0 ? "·" : formatStrokesDelta(net);
              },
            },
            { label: "Total", render: (id: string) => String(byPlayer.get(id)?.total ?? 0), strong: true },
            { label: "± Par", render: (id: string) => formatToPar(byPlayer.get(id)?.toPar ?? 0), strong: true },
          ].map((row) => (
            <tr key={row.label}>
              <th scope="row" className="sticky left-0 z-10 border-t border-line-strong bg-bg py-2.5 pr-3 text-left text-xs font-medium text-muted">
                {row.label}
              </th>
              {columns.map((p) => (
                <td key={p.id} className={cx("tabular border-t border-line-strong text-center", row.strong ? "text-base font-bold" : "text-muted")}>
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
  return (
    <div>
      <PageTitle eyebrow="Every sip, every hole">Scorecard</PageTitle>
      <ScoreGrid />
      <p className="mt-3 text-xs text-muted">Under par in green, over par in red. Scroll sideways for all players.</p>
    </div>
  );
}
