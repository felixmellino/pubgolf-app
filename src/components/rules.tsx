const RULES = [
  "One bar, one drink. Count your sips.",
  "Tell the admin, who enters them.",
  "Team score is the average per player.",
  "A bar counts once everyone has a score.",
  "Penalties add sips. Fewest sips wins.",
  "Soft drinks count too. Skip any bar you like.",
];

/** The whole game in six lines. */
export function Rules() {
  return (
    <ol className="space-y-3">
      {RULES.map((text, i) => (
        <li key={text} className="flex gap-3 text-[15px]">
          <span className="tabular w-4 shrink-0 font-semibold text-brand">{i + 1}</span>
          {text}
        </li>
      ))}
    </ol>
  );
}
