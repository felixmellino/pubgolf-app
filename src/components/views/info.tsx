"use client";

import { formatStrokesDelta } from "@/lib/format";
import { useSnapshot } from "../event-provider";
import { InstallHint } from "../install-hint";
import { PhoneIcon } from "../icons";
import { Card, Empty, PageTitle, SectionTitle, cx } from "../ui";

function Paragraphs({ text }: { text: string }) {
  const lines = text.split(/\n+/).map((l) => l.trim()).filter(Boolean);
  return (
    <div className="space-y-2.5 text-[15px] leading-relaxed">
      {lines.map((l, i) => (
        <p key={i}>{l}</p>
      ))}
    </div>
  );
}

export function InfoView() {
  const { event, penaltyTypes, bars } = useSnapshot();
  const penalties = penaltyTypes.filter((p) => p.strokes > 0);
  const bonuses = penaltyTypes.filter((p) => p.strokes < 0);
  const tel = event.emergency_number.replace(/[^\d+]/g, "");

  return (
    <div>
      <PageTitle eyebrow={event.name}>Info</PageTitle>

      {event.emergency_number && (
        <a
          href={`tel:${tel}`}
          className="mb-8 flex min-h-16 items-center gap-4 rounded-[var(--radius-card)] border border-line bg-surface px-5 active:bg-surface-2"
        >
          <PhoneIcon size={22} className="text-accent" />
          <span className="flex-1">
            <span className="block text-xs text-muted">Notfall / Ansprechperson</span>
            <span className="text-lg tabular-nums">{event.emergency_number}</span>
          </span>
          <span className="text-sm text-accent">Anrufen</span>
        </a>
      )}

      <SectionTitle>Spielregeln</SectionTitle>
      <Card className="p-5">{event.rules_text ? <Paragraphs text={event.rules_text} /> : <p className="text-muted">Noch keine Regeln hinterlegt.</p>}</Card>

      <SectionTitle>Strafen & Boni</SectionTitle>
      {penaltyTypes.length === 0 ? (
        <Empty>Kein Strafenkatalog.</Empty>
      ) : (
        <Card className="divide-y divide-line">
          {[...penalties, ...bonuses].map((p) => (
            <div key={p.id} className="flex items-start gap-4 px-5 py-3.5">
              <span
                className={cx(
                  "tabular w-10 shrink-0 pt-0.5 text-lg font-semibold",
                  p.strokes < 0 ? "text-accent" : "text-text",
                )}
              >
                {formatStrokesDelta(p.strokes)}
              </span>
              <div className="min-w-0">
                <p className="text-[15px]">{p.name}</p>
                {p.description && <p className="text-sm text-muted">{p.description}</p>}
              </div>
            </div>
          ))}
        </Card>
      )}
      <p className="mt-2 text-xs text-faint">Plus = Strafschläge, Minus = Bonus. Wird vom Admin direkt verrechnet.</p>

      <SectionTitle>Route</SectionTitle>
      {bars.length === 0 ? (
        <Empty>Die Route wird noch geplant.</Empty>
      ) : (
        <Card className="divide-y divide-line">
          {bars.map((b, i) => (
            <div key={b.id} className="flex items-center gap-4 px-5 py-3">
              <span className={cx("tabular w-5 text-sm", b.id === event.current_bar_id ? "text-accent" : "text-faint")}>{i + 1}</span>
              <div className="min-w-0 flex-1">
                <p className={cx("truncate", b.id === event.current_bar_id && "text-accent")}>{b.name}</p>
                {b.drink && <p className="truncate text-sm text-muted">{b.drink}</p>}
              </div>
              <span className="tabular text-sm text-muted">Par {b.par}</span>
            </div>
          ))}
        </Card>
      )}

      <SectionTitle>Hinweise</SectionTitle>
      <Card className="p-5">
        {event.hints_text ? <Paragraphs text={event.hints_text} /> : <p className="text-muted">Keine Hinweise.</p>}
      </Card>

      <div className="mt-8">
        <InstallHint />
      </div>
    </div>
  );
}
