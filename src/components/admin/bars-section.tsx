"use client";

import { useState } from "react";
import type { BarRow } from "@/lib/types";
import { useEvent, useSnapshot } from "../event-provider";
import { ChevronDownIcon, ChevronUpIcon, EditIcon, PinIcon, PlusIcon } from "../icons";
import { Button, Card, Empty, Field, IconButton, SectionTitle, Sheet, Stepper, TextArea, cx } from "../ui";

function BarSheet({ bar, onClose }: { bar: BarRow | "new"; onClose: () => void }) {
  const { runAdmin } = useEvent();
  const editing = bar !== "new" ? bar : null;
  const [form, setForm] = useState({
    name: editing?.name ?? "",
    address: editing?.address ?? "",
    maps_url: editing?.maps_url ?? "",
    par: editing?.par ?? 3,
    drink: editing?.drink ?? "",
    note: editing?.note ?? "",
  });
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    try {
      await fn();
      onClose();
    } catch {
      setBusy(false);
    }
  }

  const payload = { ...form, name: form.name.trim(), maps_url: form.maps_url.trim() };

  return (
    <Sheet open onClose={onClose} title={editing ? "Edit bar" : "Add bar"}>
      <div className="space-y-5">
        <Field label="Name" value={form.name} onChange={(e) => set("name", e.target.value)} maxLength={60} autoFocus={!editing} />
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-[15px]">Par</p>
            <p className="text-xs text-muted">Sips for the drink</p>
          </div>
          <Stepper label="Par" value={form.par} onChange={(v) => set("par", v ?? 1)} min={1} max={20} />
        </div>
        <Field label="Drink" placeholder="e.g. Half pint of lager" value={form.drink} onChange={(e) => set("drink", e.target.value)} maxLength={60} />
        <Field label="Address" value={form.address} onChange={(e) => set("address", e.target.value)} maxLength={200} autoComplete="street-address" />
        <Field
          label="Maps link (optional)"
          type="url"
          inputMode="url"
          placeholder="https://maps.google.com/…"
          value={form.maps_url}
          onChange={(e) => set("maps_url", e.target.value)}
          hint="Without a link, the address is searched automatically."
        />
        <TextArea label="Note (optional)" value={form.note} onChange={(e) => set("note", e.target.value)} maxLength={300} className="[&_textarea]:min-h-20" />
        <Button
          variant="primary"
          block
          disabled={busy || !payload.name}
          onClick={() =>
            run(() =>
              editing ? runAdmin({ action: "updateBar", barId: editing.id, ...payload }) : runAdmin({ action: "createBar", ...payload }),
            )
          }
        >
          Save
        </Button>
        {editing &&
          (confirmDelete ? (
            <div className="rounded-xl border border-danger/30 p-4">
              <p className="text-sm text-muted">Delete this bar including all its scores?</p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Button onClick={() => setConfirmDelete(false)}>Cancel</Button>
                <Button variant="danger" disabled={busy} onClick={() => run(() => runAdmin({ action: "deleteBar", barId: editing.id }))}>
                  Delete
                </Button>
              </div>
            </div>
          ) : (
            <Button variant="ghost" block onClick={() => setConfirmDelete(true)}>
              Delete bar
            </Button>
          ))}
      </div>
    </Sheet>
  );
}

export function BarsSection() {
  const { bars, event } = useSnapshot();
  const { runAdmin, submit } = useEvent();
  const [edit, setEdit] = useState<BarRow | "new" | null>(null);
  const totalPar = bars.reduce((s, b) => s + b.par, 0);

  return (
    <div>
      <SectionTitle
        action={
          <Button variant="ghost" className="-mr-3 min-h-10" onClick={() => setEdit("new")}>
            <PlusIcon size={18} /> Bar
          </Button>
        }
      >
        Route · {bars.length} bars · par {totalPar}
      </SectionTitle>
      {bars.length === 0 ? (
        <Empty>Add the bars in route order.</Empty>
      ) : (
        <Card className="divide-y divide-line">
          {bars.map((bar, i) => {
            const current = bar.id === event.current_bar_id;
            return (
              <div key={bar.id} className={cx("flex items-center gap-1 py-1 pl-4", current && "bg-accent-soft")}>
                <span className={cx("tabular w-6 text-sm", current ? "font-black text-text" : "text-faint")}>{i + 1}</span>
                <button type="button" onClick={() => setEdit(bar)} className="min-h-12 min-w-0 flex-1 text-left">
                  <span className="flex items-center gap-2">
                    <span className="truncate">{bar.name}</span>
                    <EditIcon size={14} className="shrink-0 text-faint" />
                  </span>
                  <span className="block truncate text-xs text-muted">
                    Par {bar.par}
                    {bar.drink && ` · ${bar.drink}`}
                  </span>
                </button>
                <IconButton
                  label={current ? "Current bar" : "Set as current bar"}
                  onClick={() => submit({ action: "setCurrentBar", barId: bar.id })}
                  className={current ? "bg-accent text-accent-ink" : undefined}
                  aria-pressed={current}
                >
                  <PinIcon size={20} />
                </IconButton>
                <div className="flex flex-col">
                  <button
                    type="button"
                    aria-label={`Move ${bar.name} up`}
                    disabled={i === 0}
                    onClick={() => void runAdmin({ action: "moveBar", barId: bar.id, direction: "up" })}
                    className="flex h-7 w-11 items-center justify-center text-muted disabled:opacity-20"
                  >
                    <ChevronUpIcon size={18} />
                  </button>
                  <button
                    type="button"
                    aria-label={`Move ${bar.name} down`}
                    disabled={i === bars.length - 1}
                    onClick={() => void runAdmin({ action: "moveBar", barId: bar.id, direction: "down" })}
                    className="flex h-7 w-11 items-center justify-center text-muted disabled:opacity-20"
                  >
                    <ChevronDownIcon size={18} />
                  </button>
                </div>
              </div>
            );
          })}
        </Card>
      )}
      <p className="mt-3 text-xs text-faint">The pin sets the current bar – everyone sees live where you are.</p>
      {edit !== null && <BarSheet bar={edit} onClose={() => setEdit(null)} />}
    </div>
  );
}
