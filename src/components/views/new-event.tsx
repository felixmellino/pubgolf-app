"use client";

import Link from "next/link";
import { useState } from "react";
import { ApiError, createEvent } from "@/lib/admin-api";
import { adminLink, saveAdminSession } from "@/lib/storage";
import { ShareIcon } from "../icons";
import { Button, Card, CopyButton, Field, PageTitle } from "../ui";

function today(): string {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

export function NewEventView() {
  const [name, setName] = useState("");
  const [date, setDate] = useState(today);
  const [creationCode, setCreationCode] = useState("");
  const [needsCode, setNeedsCode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<{ link: string; joinCode: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await createEvent({
        name: name.trim(),
        event_date: date,
        creationCode: creationCode || undefined,
      });
      saveAdminSession({ eventId: res.eventId, joinCode: res.joinCode, token: res.token, name: name.trim() });
      setCreated({ link: adminLink(window.location.origin, res.token), joinCode: res.joinCode });
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) setNeedsCode(true);
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (created) {
    return (
      <main className="mx-auto w-full max-w-md px-6 pb-10 pt-[max(3rem,env(safe-area-inset-top))]">
        <PageTitle eyebrow="Event erstellt">Dein Admin-Link</PageTitle>
        <Card className="overflow-hidden p-5 ring-2 ring-accent">
          <p className="font-display text-xl font-extrabold tracking-tight">Speichere diesen Link, er ist dein Schlüssel. 🔑</p>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Nur mit diesem Link kannst du Scores eintragen und das Event verwalten. Er wird nur jetzt angezeigt. Auf diesem
            Gerät bist du bereits angemeldet; auf einem anderen Gerät öffnest du einfach den Link.
          </p>
          <p className="tabular mt-4 select-all break-all rounded-2xl bg-surface-2 p-3 text-[13px] leading-relaxed text-text">
            {created.link}
          </p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <CopyButton value={created.link} label="Kopieren" variant="primary" />
            <Button
              onClick={() => {
                if (navigator.share) void navigator.share({ title: "Pubgolf Admin-Link", url: created.link }).catch(() => {});
              }}
              disabled={typeof navigator !== "undefined" && !navigator.share}
            >
              <ShareIcon size={18} /> Teilen
            </Button>
          </div>
          <p className="mt-3 text-xs text-faint">Tipp: An dich selbst schicken oder im Passwort-Manager speichern. Nicht in die Gruppe posten.</p>
        </Card>
        <p className="mt-6 text-sm text-muted">
          Beitritts-Code für alle anderen: <span className="tabular font-bold text-text">{created.joinCode}</span>. Die Spieler sind schon angelegt – als Nächstes stellst du die Teams zusammen.
        </p>
        <Link
          href={`/e/${created.joinCode}/admin`}
          className="mt-6 flex min-h-12 w-full items-center justify-center rounded-full bg-text text-[15px] font-semibold text-white active:bg-black"
        >
          Link gesichert – weiter zum Event
        </Link>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-md px-6 pb-10 pt-[max(3rem,env(safe-area-inset-top))]">
      <Link href="/" className="mb-6 inline-block text-sm text-muted">
        ← Zurück
      </Link>
      <PageTitle eyebrow="Für den Admin">Neues Event</PageTitle>
      <form onSubmit={submit} className="space-y-5">
        <Field label="Name" placeholder="Pubgolf 2026" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required />
        <Field label="Datum" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        {needsCode && (
          <Field
            label="Erstellungs-Code"
            hint="Auf diesem Server ist ein Code zum Erstellen von Events eingerichtet."
            value={creationCode}
            onChange={(e) => setCreationCode(e.target.value)}
            autoComplete="off"
          />
        )}
        {error && <p className="text-sm text-danger">{error}</p>}
        <Button type="submit" variant="primary" block disabled={busy || !name.trim()}>
          {busy ? "Wird erstellt…" : "Event erstellen"}
        </Button>
      </form>
    </main>
  );
}
