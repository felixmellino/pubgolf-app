import Link from "next/link";
import type { OpenBar } from "@/lib/standings";
import { ChevronRightIcon } from "./icons";
import { cx } from "./ui";

/** Lists bars whose scores are incomplete, with who is missing. With `code`, each line opens that bar for entry. */
export function OpenBarsNotice({ bars, code, className }: { bars: OpenBar[]; code?: string; className?: string }) {
  if (bars.length === 0) return null;
  return (
    <div className={cx("rounded-2xl bg-hot-soft px-4 py-3 text-sm", className)}>
      <p className="font-semibold text-danger">Scores missing</p>
      <ul className="mt-1">
        {bars.map(({ bar, hole, missing }) => {
          const line = (
            <>
              <span className="min-w-0 flex-1 truncate">
                <span className="font-semibold">
                  {hole} {bar.name}
                </span>{" "}
                <span className="text-muted">{missing.length > 4 ? `${missing.length} players` : missing.map((p) => p.name).join(", ")}</span>
              </span>
              {code && <ChevronRightIcon size={16} className="shrink-0 text-muted" />}
            </>
          );
          return (
            <li key={bar.id}>
              {code ? (
                <Link href={`/e/${code}/enter?bar=${bar.id}`} className="flex min-h-12 items-center gap-2">
                  {line}
                </Link>
              ) : (
                <span className="flex py-0.5">{line}</span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
