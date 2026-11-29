"use client";

import { useState } from "react";
import { searchNearbyBars, searchPlaces } from "@/lib/admin-api";
import { hasCoords } from "@/lib/format";
import type { NearbyBarResult, PlaceResult } from "@/lib/places";
import type { BarRow } from "@/lib/types";
import { useEvent, useSnapshot } from "../event-provider";
import { ChevronDownIcon, ChevronUpIcon, EditIcon, PinIcon, PlusIcon } from "../icons";
import { Button, Card, Empty, Field, IconButton, SectionTitle, Sheet, TextArea, cx } from "../ui";

const KIND_LABEL: Record<string, string> = { bar: "Bar", pub: "Pub", biergarten: "Beer garden", nightclub: "Club", restaurant: "Restaurant", cafe: "Café" };

/** OpenStreetMap search: pick a place to fill name, address and map position. */
function PlaceSearch({ onPick }: { onPick: (p: PlaceResult) => void }) {
  const { admin } = useEvent();
  const { bars } = useSnapshot();
  const [q, setQ] = useState("");
  const [results, setResults] = useState<PlaceResult[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Prefer results near the bars already on the route.
  const located = bars.filter(hasCoords);
  const near = located.length
    ? { lat: located.reduce((s, b) => s + b.lat, 0) / located.length, lng: located.reduce((s, b) => s + b.lng, 0) / located.length }
    : null;

  async function run(e?: React.FormEvent) {
    e?.preventDefault();
    if (!admin || q.trim().length < 2) return;
    setBusy(true);
    setError(null);
    try {
      const res = await searchPlaces(admin.eventId, admin.token, q.trim(), near);
      setResults(res.results);
    } catch (err) {
      setError((err as Error).message);
      setResults(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-2xl bg-surface-2 p-3">
      <form onSubmit={run} className="flex gap-2">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search bar, e.g. Molly Malones Berlin"
          enterKeyHint="search"
          className="min-h-11 min-w-0 flex-1 rounded-xl border border-line bg-surface px-3 text-[16px] outline-none focus:border-text"
        />
        <Button type="submit" variant="dark" className="min-h-11 px-4 text-sm" disabled={busy || q.trim().length < 2}>
          {busy ? "…" : "Search"}
        </Button>
      </form>
      {error && <p className="mt-2 text-xs text-danger">{error}</p>}
      {results && results.length === 0 && <p className="mt-2 text-xs text-muted">Nothing found. Try adding the city, or enter the bar by hand.</p>}
      {results && results.length > 0 && (
        <ul className="mt-2 max-h-60 divide-y divide-line overflow-y-auto rounded-xl bg-surface">
          {results.map((r) => (
            <li key={r.id}>
              <button
                type="button"
                onClick={() => {
                  onPick(r);
                  setResults(null);
                  setQ("");
                }}
                className="flex w-full items-start gap-2 px-3 py-2.5 text-left active:bg-surface-2"
              >
                <PinIcon size={16} className="mt-0.5 shrink-0 text-muted" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{r.name}</span>
                  <span className="block truncate text-xs text-muted">{r.address || "No address"}</span>
                </span>
                {KIND_LABEL[r.kind] && <span className="shrink-0 rounded-full bg-surface-2 px-2 py-0.5 text-[11px] text-muted">{KIND_LABEL[r.kind]}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-[11px] text-faint">Search data © OpenStreetMap contributors</p>
    </div>
  );
}

function BarSheet({ bar, onClose }: { bar: BarRow | "new"; onClose: () => void }) {
  const { runAdmin } = useEvent();
  const editing = bar !== "new" ? bar : null;
  const [form, setForm] = useState({
    name: editing?.name ?? "",
    address: editing?.address ?? "",
    maps_url: editing?.maps_url ?? "",
    drink: editing?.drink ?? "",
    note: editing?.note ?? "",
    lat: editing && hasCoords(editing) ? editing.lat : null,
    lng: editing && hasCoords(editing) ? editing.lng : null,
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
        <PlaceSearch
          onPick={(p) => setForm((f) => ({ ...f, name: p.name.slice(0, 60), address: p.address.slice(0, 200), lat: p.lat, lng: p.lng }))}
        />
        {form.lat !== null && (
          <p className="-mt-2 flex items-center gap-1.5 text-xs text-brand">
            <PinIcon size={14} /> On the map
            <button type="button" className="ml-1 text-muted underline" onClick={() => setForm((f) => ({ ...f, lat: null, lng: null }))}>
              remove
            </button>
          </p>
        )}
        <Field label="Name" value={form.name} onChange={(e) => set("name", e.target.value)} maxLength={60} autoFocus={!editing} />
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
  const { admin, runAdmin, submit } = useEvent();
  const [edit, setEdit] = useState<BarRow | "new" | null>(null);
  const [nearbyBars, setNearbyBars] = useState<NearbyBarResult[] | null>(null);
  const [nearbyBusy, setNearbyBusy] = useState(false);
  const [nearbyError, setNearbyError] = useState<string | null>(null);
  const [addingKey, setAddingKey] = useState<string | null>(null);

  async function findOpenBars() {
    if (!admin) return;
    if (!navigator.geolocation) {
      setNearbyError("Location is not available in this browser.");
      return;
    }
    setNearbyBusy(true);
    setNearbyError(null);
    setNearbyBars(null);
    try {
      const position = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: false, maximumAge: 60_000, timeout: 12_000 });
      });
      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
      const response = await searchNearbyBars(admin.eventId, admin.token, position.coords.latitude, position.coords.longitude, timeZone);
      setNearbyBars(response.results);
    } catch (err) {
      const geoError = err as GeolocationPositionError;
      if (geoError.code === 1) setNearbyError("Location permission was denied. Allow location access and try again.");
      else if (geoError.code === 2 || geoError.code === 3) setNearbyError("Could not get your location. Try again or check your device settings.");
      else setNearbyError((err as Error).message || "Nearby search failed. Try again.");
    } finally {
      setNearbyBusy(false);
    }
  }

  async function addNearbyBar(place: NearbyBarResult, placement: "next" | "end") {
    if (!admin) return;
    const key = `${place.id}:${placement}`;
    setAddingKey(key);
    setNearbyError(null);
    try {
      await runAdmin({
        action: "createBar",
        name: place.name.slice(0, 60),
        address: place.address.slice(0, 200),
        maps_url: "",
        par: 3,
        drink: "",
        note: "",
        lat: place.lat,
        lng: place.lng,
        placement,
      });
      setNearbyBars((current) => current?.filter((item) => item.id !== place.id) ?? null);
    } catch (err) {
      setNearbyError((err as Error).message || "Could not add this bar.");
    } finally {
      setAddingKey(null);
    }
  }

  return (
    <div>
      <SectionTitle
        action={
          <Button variant="ghost" className="-mr-3 min-h-10" onClick={() => setEdit("new")}>
            <PlusIcon size={18} /> Bar
          </Button>
        }
      >
        Route · {bars.length} bars
      </SectionTitle>
      <div className="mb-4 space-y-3">
        <Button variant="ghost" block onClick={() => void findOpenBars()} disabled={nearbyBusy}>
          <PinIcon size={17} /> {nearbyBusy ? "Finding open bars…" : "Find open bars nearby"}
        </Button>
        <p className="text-xs text-faint">Uses your device location. Only OpenStreetMap entries with hours marked open now are shown.</p>
        {nearbyError && <p className="text-sm text-danger">{nearbyError}</p>}
        {nearbyBars && nearbyBars.length === 0 && <Empty>No nearby bars with hours marked open right now were found.</Empty>}
        {nearbyBars && nearbyBars.length > 0 && (
          <Card className="divide-y divide-line">
            {nearbyBars.map((place) => (
              <div key={place.id} className="space-y-2 p-3">
                <div className="flex items-start gap-2">
                  <PinIcon size={16} className="mt-0.5 shrink-0 text-brand" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{place.name}</p>
                    <p className="truncate text-xs text-muted">{place.address || "Address unavailable"}</p>
                  </div>
                  <span className="shrink-0 text-xs tabular text-muted">{place.distanceMeters < 1_000 ? `${place.distanceMeters} m` : `${(place.distanceMeters / 1_000).toFixed(1)} km`}</span>
                </div>
                <div className="grid grid-cols-2 gap-2 pl-6">
                  <Button variant="dark" className="min-h-10 px-2 text-xs" disabled={addingKey !== null} onClick={() => void addNearbyBar(place, "next")}>
                    {addingKey === `${place.id}:next` ? "Adding…" : "Add as next"}
                  </Button>
                  <Button variant="ghost" className="min-h-10 px-2 text-xs" disabled={addingKey !== null} onClick={() => void addNearbyBar(place, "end")}>
                    {addingKey === `${place.id}:end` ? "Adding…" : "Add to route end"}
                  </Button>
                </div>
              </div>
            ))}
          </Card>
        )}
        <p className="text-[11px] text-faint">Nearby place data © OpenStreetMap contributors</p>
      </div>
      {bars.length === 0 ? (
        <Empty>Add the bars in route order.</Empty>
      ) : (
        <Card className="divide-y divide-line">
          {bars.map((bar, i) => {
            const current = bar.id === event.current_bar_id;
            return (
              <div key={bar.id} className={cx("flex items-center gap-1 py-1 pl-4", current && "bg-accent-soft")}>
                <span className={cx("tabular w-6 text-sm", current ? "font-bold text-text" : "text-faint")}>{i + 1}</span>
                <button type="button" onClick={() => setEdit(bar)} className="min-h-12 min-w-0 flex-1 text-left">
                  <span className="flex items-center gap-2">
                    <span className="truncate">{bar.name}</span>
                    <EditIcon size={14} className="shrink-0 text-faint" />
                  </span>
                  <span className="block truncate text-xs text-muted">
                    {bar.drink || "No drink set"}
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
