"use client";

import Link from "next/link";
import { useState } from "react";
import { ApiError, createEvent } from "@/lib/admin-api";
import { adminLink, saveAdminSession } from "@/lib/storage";
import { ChevronLeftIcon } from "../icons";
import { ShareButtons } from "../share-buttons";
import { Button, Field, PageTitle } from "../ui";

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
        <PageTitle>Save your admin link</PageTitle>
        <p className="text-[15px] text-muted">It’s the only way to enter scores. Keep it private.</p>
        <p className="tabular my-5 select-all break-all rounded-2xl bg-surface-2 p-4 text-sm">{created.link}</p>
        <ShareButtons url={created.link} title="Pubgolf admin link" />
        <Link
          href={`/e/${created.joinCode}/admin`}
          className="mt-8 flex min-h-12 w-full items-center justify-center rounded-2xl bg-accent text-[15px] font-semibold text-accent-ink active:brightness-95"
        >
          Saved, continue
        </Link>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-md px-6 pb-10 pt-[max(3rem,env(safe-area-inset-top))]">
      <Link href="/" aria-label="Back" className="-ml-3 mb-2 inline-flex size-12 items-center justify-center rounded-full text-muted active:bg-surface-2">
        <ChevronLeftIcon size={24} />
      </Link>
      <PageTitle>New event</PageTitle>
      <form onSubmit={submit} className="space-y-5">
        <Field label="Name" placeholder="Pubgolf 2026" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required />
        <Field label="Date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        {needsCode && (
          <Field
            label="Creation code"
            value={creationCode}
            onChange={(e) => setCreationCode(e.target.value)}
            autoComplete="off"
          />
        )}
        {error && <p className="text-sm text-danger">{error}</p>}
        <Button type="submit" variant="primary" block disabled={busy || !name.trim()}>
          {busy ? "Creating…" : "Create"}
        </Button>
      </form>
    </main>
  );
}
