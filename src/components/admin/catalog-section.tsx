"use client";

import { useState } from "react";
import { formatStrokesDelta } from "@/lib/format";
import type { PenaltyTypeRow } from "@/lib/types";
import { useEvent, useSnapshot } from "../event-provider";
import { ChevronRightIcon, PlusIcon } from "../icons";
import { Button, Empty, Field, IconButton, List, Sheet, cx } from "../ui";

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
    <Sheet open onClose={onClose} title={editing ? "Edit penalty" : "New penalty"}>
      <div className="space-y-5">
        <Field label="Name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} autoFocus={!editing} />
        <div className="flex items-center justify-between">
          <p className="text-[15px]">Sips</p>
          <div className="flex items-center gap-1">
            <IconButton label="Less" onClick={() => step(-1)} className="border border-line text-xl">
              −
            </IconButton>
            <span className={cx("tabular w-12 text-center text-2xl font-semibold", strokes < 0 && "text-brand")}>{formatStrokesDelta(strokes)}</span>
            <IconButton label="More" onClick={() => step(1)} className="border border-line text-xl">
              +
            </IconButton>
          </div>
        </div>
        <Field label="Description" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={200} />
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
          Save
        </Button>
        {editing && (
          <Button variant="ghost" block disabled={busy} onClick={() => run(() => runAdmin({ action: "deletePenaltyType", penaltyTypeId: editing.id }))}>
            Delete penalty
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
      <Button variant="primary" block className="mb-4" onClick={() => setEdit("new")}>
        <PlusIcon size={18} /> Add penalty
      </Button>
      {penaltyTypes.length === 0 ? (
        <Empty>No penalties yet</Empty>
      ) : (
        <List>
          {penaltyTypes.map((p) => (
            <button key={p.id} type="button" onClick={() => setEdit(p)} className="flex min-h-14 w-full items-center gap-4 px-4 py-2 text-left active:bg-surface-2">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[17px] font-medium">{p.name}</span>
                {p.description && <span className="block truncate text-sm text-muted">{p.description}</span>}
              </span>
              <span className={cx("tabular text-[17px] font-bold", p.strokes < 0 ? "text-brand" : "text-danger")}>{formatStrokesDelta(p.strokes)}</span>
              <ChevronRightIcon size={18} className="text-faint" />
            </button>
          ))}
        </List>
      )}
      {edit !== null && <PenaltyTypeSheet item={edit} onClose={() => setEdit(null)} />}
    </div>
  );
}
