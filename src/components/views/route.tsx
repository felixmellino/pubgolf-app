"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { hasCoords, mapsHref } from "@/lib/format";
import { useSnapshot } from "../event-provider";
import { CheckIcon, ChevronDownIcon, PinIcon } from "../icons";
import { Empty, cx } from "../ui";

// MapLibre needs the browser (window), so the map is loaded client-side only.
const RouteMap = dynamic(() => import("../route-map"), {
  ssr: false,
  loading: () => <div className="h-[260px] animate-pulse rounded-[var(--radius-card)] bg-surface-2" />,
});

export function RouteView() {
  const { bars, event } = useSnapshot();
  const currentIdx = bars.findIndex((b) => b.id === event.current_bar_id);
  const finished = event.status === "finished";

  // Mid-event, bars already left behind are tucked away so the current one comes first.
  const doneCount = finished ? 0 : Math.max(0, currentIdx);
  // The scorecard links to a single bar (#bar-…). The router sets the hash only after the first render.
  const [linked, setLinked] = useState("");
  const [toggled, setToggled] = useState<boolean | null>(null);
  const linkedIdx = bars.findIndex((b) => `bar-${b.id}` === linked);
  const showDone = toggled ?? (linkedIdx >= 0 && linkedIdx < doneCount);
  useEffect(() => {
    const t = setTimeout(() => setLinked(window.location.hash.slice(1)), 0);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    if (linked) document.getElementById(linked)?.scrollIntoView({ block: "center" });
  }, [linked]);

  if (bars.length === 0) return <Empty>No bars yet</Empty>;

  return (
    <div>
      {bars.some(hasCoords) && (
        <div className="mb-2">
          <RouteMap bars={bars} currentId={finished ? null : event.current_bar_id} />
        </div>
      )}
      {doneCount > 0 && (
        <button
          type="button"
          aria-expanded={showDone}
          onClick={() => setToggled(!showDone)}
          className="-mx-4 flex min-h-12 w-[calc(100%+2rem)] items-center gap-4 px-4 text-left text-sm font-medium text-muted active:bg-surface-2"
        >
          <span className="flex size-8 items-center justify-center">
            <CheckIcon size={18} />
          </span>
          <span className="flex-1">{doneCount} done</span>
          <ChevronDownIcon size={18} className={cx("mr-3.5 transition-transform", showDone && "rotate-180")} />
        </button>
      )}
      <ol className="-mx-4 divide-y divide-line border-b border-line">
        {bars.map((bar, i) => {
          if (i < doneCount && !showDone) return null;
          const current = !finished && i === currentIdx;
          const done = finished || i < currentIdx;
          const href = mapsHref(bar);
          return (
            <li key={bar.id} id={`bar-${bar.id}`} aria-current={current ? "step" : undefined} className={cx("flex items-center gap-4 py-3 pl-4 pr-2", current && "bg-accent-soft")}>
              <span
                className={cx(
                  "tabular flex size-8 shrink-0 items-center justify-center rounded-full text-[15px] font-semibold",
                  current ? "bg-accent text-accent-ink" : done ? "text-faint" : "bg-surface-2 text-text",
                )}
              >
                {i + 1}
              </span>
              <div className={cx("min-w-0 flex-1", done && "text-muted")}>
                <p className="text-[17px] font-semibold leading-snug">{bar.name}</p>
                {bar.drink && <p className="text-[15px] text-muted">{bar.drink}</p>}
                {bar.note && <p className="mt-1 text-sm text-muted">{bar.note}</p>}
              </div>
              {href && (
                <a
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Open ${bar.name} in Maps`}
                  className="inline-flex size-12 shrink-0 items-center justify-center rounded-full text-brand active:bg-surface-2"
                >
                  <PinIcon size={22} />
                </a>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
