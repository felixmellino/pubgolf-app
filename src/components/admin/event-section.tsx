"use client";

import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { useIsClient } from "@/lib/use-is-client";
import { adminLink, removeAdminSession } from "@/lib/storage";
import type { EventMode, EventStatus } from "@/lib/types";
import { useEvent, useSnapshot } from "../event-provider";
import { ShareIcon } from "../icons";
import { Button, Card, CopyButton, Field, SectionTitle, Segmented, Sheet, Toggle, useToast } from "../ui";

function JoinQr({ url }: { url: string }) {
  const [svg, setSvg] = useState("");
  useEffect(() => {
    // Dark modules on a light field: inverted QR codes don't scan on every phone.
    QRCode.toString(url, { type: "svg", margin: 2, errorCorrectionLevel: "M", color: { dark: "#0b0d0c", light: "#ebe8e1" } })
      .then(setSvg)
      .catch(() => setSvg(""));
  }, [url]);
  return (
    <div
      className="mx-auto aspect-square w-full max-w-[220px] overflow-hidden rounded-2xl [&>svg]:h-full [&>svg]:w-full"
      role="img"
      aria-label={`QR-Code für ${url}`}
      // Generated locally by the qrcode library from our own URL.
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}

function StatusCard() {
  const { event } = useSnapshot();
  const { runAdmin } = useEvent();
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [busy, setBusy] = useState(false);

  async function setStatus(status: EventStatus) {
    setBusy(true);
    try {
      await runAdmin({ action: "setStatus", status });
    } finally {
      setBusy(false);
      setConfirmEnd(false);
    }
  }

  return (
    <Card className="p-5">
      <p className="text-[13px] text-muted">Status</p>
      <p className="mt-1 font-display text-xl font-semibold">
        {event.status === "setup" ? "Vorbereitung" : event.status === "live" ? "Event läuft" : "Event beendet"}
      </p>
      <div className="mt-4">
        {event.status === "setup" && (
          <Button variant="primary" block disabled={busy} onClick={() => setStatus("live")}>
            Event starten
          </Button>
        )}
        {event.status === "live" && (
          <div className="grid grid-cols-2 gap-2">
            <Button disabled={busy} onClick={() => setStatus("setup")}>
              Pausieren
            </Button>
            <Button variant="danger" disabled={busy} onClick={() => setConfirmEnd(true)}>
              Event beenden
            </Button>
          </div>
        )}
        {event.status === "finished" && (
          <Button block disabled={busy} onClick={() => setStatus("live")}>
            Wieder öffnen (zum Korrigieren)
          </Button>
        )}
      </div>
      <Sheet open={confirmEnd} onClose={() => setConfirmEnd(false)} title="Event beenden?">
        <p className="text-sm leading-relaxed text-muted">
          Danach startet die Siegerehrung und das Ergebnis wird schreibgeschützt archiviert. Du kannst das Event später wieder
          öffnen, falls etwas korrigiert werden muss.
        </p>
        <div className="mt-6 grid grid-cols-2 gap-2">
          <Button onClick={() => setConfirmEnd(false)}>Abbrechen</Button>
          <Button variant="primary" disabled={busy} onClick={() => setStatus("finished")}>
            Beenden
          </Button>
        </div>
      </Sheet>
    </Card>
  );
}

function ShareCard() {
  const { event } = useSnapshot();
  const origin = useIsClient() ? window.location.origin : "";
  const joinUrl = `${origin}/join/${event.join_code}`;
  return (
    <Card className="p-5">
      <div className="mb-5 text-center">
        <p className="text-[13px] text-muted">Beitritts-Code</p>
        <p className="tabular mt-1 text-[40px] font-semibold tracking-[0.25em] text-accent">{event.join_code}</p>
      </div>
      {origin && <JoinQr url={joinUrl} />}
      <div className="mt-5 grid grid-cols-2 gap-2">
        <CopyButton value={joinUrl} label="Link kopieren" />
        <Button
          onClick={() => {
            if (navigator.share) void navigator.share({ title: event.name, text: `Pubgolf: ${event.name} – Code ${event.join_code}`, url: joinUrl }).catch(() => {});
          }}
        >
          <ShareIcon size={18} /> Teilen
        </Button>
      </div>
    </Card>
  );
}

function AdminKeyCard() {
  const { admin } = useEvent();
  const router = useRouter();
  const [show, setShow] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const origin = useIsClient() ? window.location.origin : "";
  if (!admin) return null;
  const link = adminLink(origin, admin.token);
  return (
    <Card className="p-5">
      <p className="font-display font-semibold">Admin-Link</p>
      <p className="mt-1 text-sm text-muted">Dein Schlüssel für andere Geräte. Nicht in die Gruppe posten.</p>
      {show && <p className="tabular mt-3 select-all break-all rounded-xl border border-line bg-bg p-3 text-[13px]">{link}</p>}
      <div className="mt-4 grid grid-cols-2 gap-2">
        <Button onClick={() => setShow((s) => !s)}>{show ? "Verbergen" : "Anzeigen"}</Button>
        <CopyButton value={link} />
      </div>
      <Button variant="ghost" block className="mt-2" onClick={() => setConfirm(true)}>
        Auf diesem Gerät abmelden
      </Button>
      <Sheet open={confirm} onClose={() => setConfirm(false)} title="Abmelden?">
        <p className="text-sm text-muted">Der Admin-Zugang wird von diesem Gerät entfernt. Zurück kommst du nur mit dem Admin-Link.</p>
        <div className="mt-6 grid grid-cols-2 gap-2">
          <Button onClick={() => setConfirm(false)}>Abbrechen</Button>
          <Button
            variant="danger"
            onClick={() => {
              removeAdminSession(admin.eventId);
              router.replace(`/e/${admin.joinCode}`);
              window.location.reload();
            }}
          >
            Abmelden
          </Button>
        </div>
      </Sheet>
    </Card>
  );
}

function SettingsCard() {
  const { event } = useSnapshot();
  const { runAdmin } = useEvent();
  const toast = useToast();
  const [name, setName] = useState(event.name);
  const [date, setDate] = useState(event.event_date.slice(0, 10));
  const [busy, setBusy] = useState(false);
  const dirty = name.trim() !== event.name || date !== event.event_date.slice(0, 10);

  return (
    <Card className="space-y-5 p-5">
      <Field label="Name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
      <Field label="Datum" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      {dirty && (
        <Button
          variant="primary"
          block
          disabled={busy || !name.trim()}
          onClick={async () => {
            setBusy(true);
            try {
              await runAdmin({ action: "updateEvent", name: name.trim(), event_date: date });
              toast("Gespeichert");
            } finally {
              setBusy(false);
            }
          }}
        >
          Speichern
        </Button>
      )}
      <div>
        <p className="mb-1.5 text-[13px] text-muted">Modus</p>
        <Segmented<EventMode>
          label="Event-Modus"
          value={event.mode}
          onChange={(mode) => void runAdmin({ action: "updateEvent", mode })}
          options={[
            { value: "both", label: "Beides" },
            { value: "teams", label: "Teams" },
            { value: "solo", label: "Einzel" },
          ]}
        />
      </div>
      <Toggle
        label="Selbst beitreten"
        description="Teilnehmer dürfen sich mit Namen selbst eintragen"
        checked={event.allow_self_join}
        onChange={(v) => void runAdmin({ action: "updateEvent", allow_self_join: v })}
      />
    </Card>
  );
}

export function EventSection() {
  return (
    <div>
      <StatusCard />
      <SectionTitle>Einladen</SectionTitle>
      <ShareCard />
      <SectionTitle>Einstellungen</SectionTitle>
      <SettingsCard />
      <SectionTitle>Zugang</SectionTitle>
      <AdminKeyCard />
    </div>
  );
}
