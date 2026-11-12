"use client";

import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { useIsClient } from "@/lib/use-is-client";
import { adminLink, removeAdminSession } from "@/lib/storage";
import type { EventStatus } from "@/lib/types";
import { useEvent, useSnapshot } from "../event-provider";
import { ShareIcon } from "../icons";
import { Button, Card, CopyButton, Field, SectionTitle, Sheet, useToast } from "../ui";

function JoinQr({ url }: { url: string }) {
  const [svg, setSvg] = useState("");
  useEffect(() => {
    // Dark modules on a light field: inverted QR codes don't scan on every phone.
    QRCode.toString(url, { type: "svg", margin: 2, errorCorrectionLevel: "M", color: { dark: "#0f1311", light: "#ffffff" } })
      .then(setSvg)
      .catch(() => setSvg(""));
  }, [url]);
  return (
    <div
      className="mx-auto aspect-square w-full max-w-[220px] overflow-hidden rounded-2xl [&>svg]:h-full [&>svg]:w-full"
      role="img"
      aria-label={`QR code for ${url}`}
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
        {event.status === "setup" ? "Getting ready" : event.status === "live" ? "Event is live" : "Event finished"}
      </p>
      <div className="mt-4">
        {event.status === "setup" && (
          <Button variant="primary" block disabled={busy} onClick={() => setStatus("live")}>
            Start event
          </Button>
        )}
        {event.status === "live" && (
          <div className="grid grid-cols-2 gap-2">
            <Button disabled={busy} onClick={() => setStatus("setup")}>
              Pause
            </Button>
            <Button variant="danger" disabled={busy} onClick={() => setConfirmEnd(true)}>
              Finish event
            </Button>
          </div>
        )}
        {event.status === "finished" && (
          <Button block disabled={busy} onClick={() => setStatus("live")}>
            Reopen (to correct)
          </Button>
        )}
      </div>
      <Sheet open={confirmEnd} onClose={() => setConfirmEnd(false)} title="Finish event?">
        <p className="text-sm leading-relaxed text-muted">
          This starts the awards ceremony and archives the result as read-only. You can reopen the event later if
          something needs fixing.
        </p>
        <div className="mt-6 grid grid-cols-2 gap-2">
          <Button onClick={() => setConfirmEnd(false)}>Cancel</Button>
          <Button variant="primary" disabled={busy} onClick={() => setStatus("finished")}>
            Finish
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
        <p className="text-[13px] text-muted">Join code</p>
        <p className="tabular mt-1 text-[30px] font-semibold tracking-[0.2em]">{event.join_code}</p>
      </div>
      {origin && <JoinQr url={joinUrl} />}
      <div className="mt-5 grid grid-cols-2 gap-2">
        <CopyButton value={joinUrl} label="Copy link" />
        <Button
          onClick={() => {
            if (navigator.share) void navigator.share({ title: event.name, text: `Pubgolf: ${event.name} – code ${event.join_code}`, url: joinUrl }).catch(() => {});
          }}
        >
          <ShareIcon size={18} /> Share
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
      <p className="font-display font-semibold">Admin link</p>
      <p className="mt-1 text-sm text-muted">Your key for other devices. Don’t post it in the group chat.</p>
      {show && <p className="tabular mt-3 select-all break-all rounded-xl border border-line bg-bg p-3 text-[13px]">{link}</p>}
      <div className="mt-4 grid grid-cols-2 gap-2">
        <Button onClick={() => setShow((s) => !s)}>{show ? "Hide" : "Show"}</Button>
        <CopyButton value={link} />
      </div>
      <Button variant="ghost" block className="mt-2" onClick={() => setConfirm(true)}>
        Sign out on this device
      </Button>
      <Sheet open={confirm} onClose={() => setConfirm(false)} title="Sign out?">
        <p className="text-sm text-muted">Admin access is removed from this device. You can only get back in with the admin link.</p>
        <div className="mt-6 grid grid-cols-2 gap-2">
          <Button onClick={() => setConfirm(false)}>Cancel</Button>
          <Button
            variant="danger"
            onClick={() => {
              removeAdminSession(admin.eventId);
              router.replace(`/e/${admin.joinCode}`);
              window.location.reload();
            }}
          >
            Sign out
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
      <Field label="Date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      {dirty && (
        <Button
          variant="primary"
          block
          disabled={busy || !name.trim()}
          onClick={async () => {
            setBusy(true);
            try {
              await runAdmin({ action: "updateEvent", name: name.trim(), event_date: date });
              toast("Saved");
            } finally {
              setBusy(false);
            }
          }}
        >
          Save
        </Button>
      )}
    </Card>
  );
}

export function EventSection() {
  return (
    <div>
      <StatusCard />
      <SectionTitle>Invite</SectionTitle>
      <ShareCard />
      <SectionTitle>Settings</SectionTitle>
      <SettingsCard />
      <SectionTitle>Access</SectionTitle>
      <AdminKeyCard />
    </div>
  );
}
