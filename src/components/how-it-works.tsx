"use client";

import { useState } from "react";
import { Sheet } from "./ui";

const RULES: [string, string][] = [
  ["Each bar is a hole", "Every bar has a set drink. Finish it in as few sips as you can."],
  ["Tell the admin your sips", "They enter everyone’s score. You just watch it happen here."],
  ["Teams play on average", "Your team’s score is the average sips per player, so team size doesn’t matter."],
  ["A bar counts when it’s complete", "Everyone needs a score there or is marked as not playing."],
  ["Penalties add sips", "They’re shared across the team. See the Penalties tab."],
  ["Fewest sips wins", "Soft drinks and water count too. Skip a bar whenever you like."],
];

/** Text link that opens the short rules. */
export function HowItWorks({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className ?? "min-h-12 shrink-0 px-1 text-xs font-semibold text-brand"}>
        How it works
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="How it works">
        <ol className="space-y-4">
          {RULES.map(([title, text], i) => (
            <li key={title} className="flex gap-3">
              <span className="tabular flex size-7 shrink-0 items-center justify-center rounded-full bg-accent-soft text-sm font-semibold text-brand">{i + 1}</span>
              <div>
                <p className="text-[15px] font-semibold">{title}</p>
                <p className="text-sm text-muted">{text}</p>
              </div>
            </li>
          ))}
        </ol>
      </Sheet>
    </>
  );
}
