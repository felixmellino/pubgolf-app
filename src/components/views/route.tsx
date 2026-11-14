"use client";

import dynamic from "next/dynamic";
import { hasCoords, mapsHref } from "@/lib/format";
import { useSnapshot } from "../event-provider";
import { CheckIcon, PinIcon } from "../icons";
import { Empty, PageTitle, cx } from "../ui";

// Leaflet needs the browser (window), so the map is loaded client-side only.
const RouteMap = dynamic(() => import("../route-map"), {
  ssr: false,
  loading: () => <div className="h-[260px] animate-pulse rounded-[var(--radius-card)] bg-surface-2" />,
});

export function RouteView() {
  const { bars, event } = useSnapshot();
  const currentIdx = bars.findIndex((b) => b.id === event.current_bar_id);

  return (
    <div>
      <PageTitle eyebrow={`${bars.length} stops`}>Route</PageTitle>
      {bars.some(hasCoords) && (
        <div className="mb-6">
          <RouteMap bars={bars} currentId={event.status === "finished" ? null : event.current_bar_id} />
        </div>
      )}
      {bars.length === 0 ? (
        <Empty>The route is still being planned.</Empty>
      ) : (
        <ol className="relative">
          {bars.map((bar, i) => {
            const state = event.status === "finished" || (currentIdx >= 0 && i < currentIdx) ? "done" : i === currentIdx ? "current" : i === currentIdx + 1 ? "next" : "todo";
            const href = mapsHref(bar);
            return (
              <li key={bar.id} className="relative flex gap-4 pb-6 last:pb-0">
                {i < bars.length - 1 && (
                  <span
                    className={cx("absolute left-[15px] top-9 h-[calc(100%-2.25rem)] w-px", state === "done" ? "bg-line-strong" : "bg-line")}
                    aria-hidden="true"
                  />
                )}
                <span
                  className={cx(
                    "tabular relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full border text-sm",
                    state === "current" && "border-text bg-accent text-accent-ink font-bold",
                    state === "done" && "border-line-strong bg-surface-2 text-muted",
                    (state === "next" || state === "todo") && "border-line bg-bg text-muted",
                  )}
                >
                  {state === "done" ? <CheckIcon size={16} /> : i + 1}
                </span>
                <div
                  className={cx(
                    "min-w-0 flex-1 rounded-[var(--radius-card)] border p-4",
                    state === "current" ? "border-transparent bg-surface shadow-[var(--shadow-card)] ring-2 ring-accent" : "border-transparent bg-surface shadow-[var(--shadow-card)]",
                    state === "done" && "opacity-60",
                  )}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      {state === "current" && <p className="mb-1 inline-block rounded-full bg-accent px-2 py-0.5 text-[11px] font-bold text-accent-ink">We’re here</p>}
                      {state === "next" && <p className="mb-0.5 text-xs text-muted">Up next</p>}
                      <p className="text-[16px] font-semibold">{bar.name}</p>
                      {bar.address && <p className="mt-0.5 text-sm text-muted">{bar.address}</p>}
                    </div>
                  </div>
                  {bar.drink && (
                    <p className="mt-3 inline-block rounded-lg border border-line px-2.5 py-1 text-sm">{bar.drink}</p>
                  )}
                  {bar.note && <p className="mt-3 text-sm leading-relaxed text-muted">{bar.note}</p>}
                  {href && (
                    <a
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-3 inline-flex min-h-11 items-center gap-1.5 text-sm text-muted active:text-text"
                    >
                      <PinIcon size={16} /> Open map
                    </a>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
