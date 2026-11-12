"use client";

import { useState } from "react";
import { formatStrokesDelta } from "@/lib/format";
import type { PenaltyTypeRow } from "@/lib/types";
import { useEvent, useSnapshot } from "../event-provider";
import { EditIcon, PlusIcon } from "../icons";
import { Button, Card, Empty, Field, IconButton, SectionTitle, Sheet, TextArea, cx, useToast } from "../ui";

function TextsCard() {
  const { event } = useSnapshot();
  const { runAdmin } = useEvent();
  const toast = useToast();
  const [rules, setRules] = useState(event.rules_text);
  const [hints, setHints] = useState(event.hints_text);
  const [phone, setPhone] = useState(event.emergency_number);
  const [busy, setBusy] = useState(false);
  const dirty = rules !== event.rules_text || hints !== event.hints_text || phone !== event.emergency_number;

  return (
    <Card className="space-y-5 p-5">
      <TextArea label="Spielregeln" value={rules} onChange={(e) => setRules(e.target.value)} maxLength={4000} rows={7} />
      <TextArea label="Hinweise (Alkoholfrei, Heimweg, …)" value={hints} onChange={(e) => setHints(e.target.value)} maxLength={4000} rows={5} />
      <Field
        label="Notfallnummer / Ansprechperson"
        type="tel"
        inputMode="tel"
        placeholder="+49 …"
        value={phone}
        onChange={(e) => setPhone(e.target.value)}
        maxLength={40}
        hint="Erscheint oben im Info-Tab mit Anruf-Button."
      />
      <Button
        variant="primary"
        block
        disabled={!dirty || busy}
        onClick={async () => {
          setBusy(true);
          try {
            await runAdmin({ action: "updateEvent", rules_text: rules, hints_text: hints, emergency_number: phone });
            toast("Info-Texte gespeichert");
          } finally {
            setBusy(false);
          }
        }}
      >
        {dirty ? "Speichern" : "Gespeichert"}
      </Button>
    </Card>
  );
}

function PenaltyTypeSheet({ item, onClose }: { item: PenaltyTypeRow | "new"; onClose: () => void }) {
  const { runAdmin } = useEvent();
  const editing = item !== "new" ? item : null;
  const [name, setName] = useState(editing?.name ?? "");
  const [strokes, setStrokes] = useState(editing?.strokes ?? 1);
  const [description, setDescription] = useState(editing?.description ?? "");
  const [busy, setBusy] = useState(false);

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    try {
      await fn();
      onClose();
    } catch {
      setBusy(false);
    }
  }

  // Skip 0: an entry must be a penalty or a bonus.
  const step = (d: number) => setStrokes((v) => Math.max(-10, Math.min(10, v + d === 0 ? v + 2 * d : v + d)));

  return (
    <Sheet open onClose={onClose} title={editing ? "Eintrag bearbeiten" : "Strafe / Bonus anlegen"}>
      <div className="space-y-5">
        <Field label="Name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="z. B. Verschüttet" autoFocus={!editing} />
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[15px]">Wirkung</p>
            <p className="text-xs text-muted">{strokes > 0 ? "Strafe: Schläge dazu" : "Bonus: Schläge abziehen"}</p>
          </div>
          <div className="flex items-center gap-1">
            <IconButton label="weniger" onClick={() => step(-1)} className="border border-line text-xl">
              −
            </IconButton>
            <span className={cx("tabular w-12 text-center text-2xl font-semibold", strokes < 0 && "text-accent")}>{formatStrokesDelta(strokes)}</span>
            <IconButton label="mehr" onClick={() => step(1)} className="border border-line text-xl">
              +
            </IconButton>
          </div>
        </div>
        <Field label="Beschreibung" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={200} />
        <Button
          variant="primary"
          block
          disabled={busy || !name.trim()}
          onClick={() =>
            run(() =>
              editing
                ? runAdmin({ action: "updatePenaltyType", penaltyTypeId: editing.id, name: name.trim(), strokes, description: description.trim() })
                : runAdmin({ action: "createPenaltyType", name: name.trim(), strokes, description: description.trim() }),
            )
          }
        >
          Speichern
        </Button>
        {editing && (
          <Button variant="ghost" block disabled={busy} onClick={() => run(() => runAdmin({ action: "deletePenaltyType", penaltyTypeId: editing.id }))}>
            Aus Katalog löschen (vergebene bleiben)
          </Button>
        )}
      </div>
    </Sheet>
  );
}

export function CatalogSection() {
  const { penaltyTypes } = useSnapshot();
  const [edit, setEdit] = useState<PenaltyTypeRow | "new" | null>(null);

  return (
    <div>
      <SectionTitle
        action={
          <Button variant="ghost" className="-mr-3 min-h-10" onClick={() => setEdit("new")}>
            <PlusIcon size={18} /> Eintrag
          </Button>
        }
      >
        Strafenkatalog
      </SectionTitle>
      {penaltyTypes.length === 0 ? (
        <Empty>Noch keine Strafen oder Boni.</Empty>
      ) : (
        <Card className="divide-y divide-line">
          {penaltyTypes.map((p) => (
            <button key={p.id} type="button" onClick={() => setEdit(p)} className="flex min-h-14 w-full items-center gap-4 px-4 py-2 text-left active:bg-surface-2">
              <span className={cx("tabular w-9 font-semibold", p.strokes < 0 ? "text-accent" : "text-text")}>{formatStrokesDelta(p.strokes)}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate">{p.name}</span>
                {p.description && <span className="block truncate text-xs text-muted">{p.description}</span>}
              </span>
              <EditIcon size={16} className="text-faint" />
            </button>
          ))}
        </Card>
      )}
      <p className="mt-2 text-xs text-faint">Änderungen wirken sich nur auf künftig vergebene Strafen aus.</p>

      <SectionTitle>Info-Texte</SectionTitle>
      <TextsCard />

      {edit !== null && <PenaltyTypeSheet item={edit} onClose={() => setEdit(null)} />}
    </div>
  );
}
