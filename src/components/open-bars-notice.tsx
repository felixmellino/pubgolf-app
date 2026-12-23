import type { OpenBar } from "@/lib/standings";
import { cx } from "./ui";

/** Lists bars whose scores are incomplete, with who is missing. Renders nothing if there are none. */
export function OpenBarsNotice({ bars, className }: { bars: OpenBar[]; className?: string }) {
  if (bars.length === 0) return null;
  return (
    <div className={cx("rounded-2xl bg-hot-soft px-4 py-3 text-sm", className)}>
      <p className="font-semibold text-danger">Not counted yet – scores missing</p>
      <ul className="mt-1 space-y-0.5">
        {bars.map(({ bar, hole, missing }) => (
          <li key={bar.id}>
            <span className="font-medium">
              Hole {hole} · {bar.name}:
            </span>{" "}
            <span className="text-muted">
              {missing.length > 4 ? `${missing.length} players` : missing.map((p) => p.name).join(", ")}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
