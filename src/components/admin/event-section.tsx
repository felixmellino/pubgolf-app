"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import { useEffect, useState, type ReactNode } from "react";
import type { AdminSection } from "@/lib/admin-sections";
import { useIsClient } from "@/lib/use-is-client";
import { adminLink, forgetEvent, removeAdminSession } from "@/lib/storage";
import type { EventStatus } from "@/lib/types";
import { useEvent, useSnapshot } from "../event-provider";
import { ChevronRightIcon, ClockIcon, EditIcon, KeyIcon, RouteIcon, ShareIcon, TrashIcon, UsersIcon, WarningIcon } from "../icons";
import { FinishEventSheet } from "../finish-event-sheet";
import { ShareButtons } from "../share-buttons";
import { Button, Field, List, Sheet, cx } from "../ui";

function JoinQr({ url }: { url: string }) {
  const [svg, setSvg] = useState("");
  useEffect(() => {
    // Dark modules on a light field: inverted QR codes don't scan on every phone.
    QRCode.toString(url, { type: "svg", margin: 2, errorCorrectionLevel: "M", color: { dark: "#101512", light: "#ffffff" } })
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

function StatusActions() {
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
    }
  }

  return (
    <div className="mb-6">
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
            <Button variant="primary" disabled={busy} onClick={() => setConfirmEnd(true)}>
              Finish event
            </Button>
          </div>
        )}
        {event.status === "finished" && (
          <Button block disabled={busy} onClick={() => setStatus("live")}>
            Reopen event
          </Button>
        )}
      <FinishEventSheet open={confirmEnd} onClose={() => setConfirmEnd(false)} />
    </div>
  );
}

function InviteSheet({ onClose }: { onClose: () => void }) {
  const { event } = useSnapshot();
  const origin = useIsClient() ? window.location.origin : "";
  const joinUrl = `${origin}/join/${event.join_code}`;
  return (
    <Sheet open onClose={onClose} title="Invite">
      {origin && <JoinQr url={joinUrl} />}
      <p className="tabular mb-6 mt-2 text-center text-[32px] font-bold tracking-[0.15em]">{event.join_code}</p>
      <ShareButtons url={joinUrl} title={event.name} />
    </Sheet>
  );
}

function AdminLinkSheet({ onClose }: { onClose: () => void }) {
  const { admin } = useEvent();
  const router = useRouter();
  const [confirm, setConfirm] = useState(false);
  const origin = useIsClient() ? window.location.origin : "";
  if (!admin) return null;
  const link = adminLink(origin, admin.token);
  return (
    <Sheet open onClose={onClose} title={confirm ? "Sign out?" : "Admin link"}>
      <p className="mb-5 text-[15px] text-muted">
        {confirm ? "You’ll need the admin link to get back in." : "Opens the event as admin on another device. Keep it private."}
      </p>
      {confirm ? (
        <div className="grid grid-cols-2 gap-2">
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
      ) : (
        <>
          <ShareButtons url={link} title="Pubgolf admin link" />
          <Button variant="ghost" block className="mt-2" onClick={() => setConfirm(true)}>
            Sign out on this device
          </Button>
        </>
      )}
    </Sheet>
  );
}

function DetailsSheet({ onClose }: { onClose: () => void }) {
  const { event } = useSnapshot();
  const { runAdmin } = useEvent();
  const [name, setName] = useState(event.name);
  const [date, setDate] = useState(event.event_date.slice(0, 10));
  const [busy, setBusy] = useState(false);
  const dirty = name.trim() !== event.name || date !== event.event_date.slice(0, 10);

  return (
    <Sheet open onClose={onClose} title="Name and date">
      <div className="space-y-5">
      <Field label="Name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
      <Field label="Date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        <Button
          variant="primary"
          block
          disabled={busy || !dirty || !name.trim()}
          onClick={async () => {
            setBusy(true);
            try {
              await runAdmin({ action: "updateEvent", name: name.trim(), event_date: date });
              onClose();
            } catch {
              // runAdmin already showed the reason.
            } finally {
              setBusy(false);
            }
          }}
        >
          Save
        </Button>
      </div>
    </Sheet>
  );
}

function DeleteSheet({ onClose }: { onClose: () => void }) {
  const { event } = useSnapshot();
  const { runAdmin } = useEvent();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const matches = code.trim().toUpperCase() === event.join_code;

  return (
      <Sheet open onClose={() => !busy && onClose()} title="Delete event?">
        <p className="text-[15px] text-muted">
          Everything is gone for everyone. Enter <span className="tabular font-semibold text-text">{event.join_code}</span> to confirm.
        </p>
        <Field
          className="mt-4"
          label="Join code"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          maxLength={6}
        />
        <div className="mt-5 grid grid-cols-2 gap-2">
          <Button disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="danger"
            disabled={!matches || busy}
            onClick={async () => {
              setBusy(true);
              try {
                await runAdmin({ action: "deleteEvent", confirmCode: code.trim() });
                forgetEvent(event.join_code);
                // Full reload so no cached state of the deleted event survives.
                window.location.replace("/?home=1");
              } catch {
                setBusy(false);
              }
            }}
          >
            {busy ? "Deleting…" : "Delete"}
          </Button>
        </div>
      </Sheet>
  );
}

type OpenSheet = "invite" | "details" | "link" | "delete";

const rowClass = "flex min-h-14 w-full items-center gap-4 px-4 text-left text-[17px] font-medium active:bg-surface-2";

/** Settings: everything that isn't needed while playing, one tap away. */
export function EventSection() {
  const { event, teams, bars, penaltyTypes } = useSnapshot();
  const { code } = useEvent();
  const [sheet, setSheet] = useState<OpenSheet | null>(null);
  const close = () => setSheet(null);

  const link = (section: AdminSection, label: string, icon: ReactNode, value?: ReactNode) => (
    <Link href={`/e/${code}/admin?s=${section}`} className={rowClass}>
      <RowContent icon={icon} label={label} value={value} />
    </Link>
  );
  const button = (target: OpenSheet, label: string, icon: ReactNode, value?: ReactNode) => (
    <button type="button" onClick={() => setSheet(target)} className={cx(rowClass, target === "delete" && "text-danger")}>
      <RowContent icon={icon} label={label} value={value} />
    </button>
  );

  return (
    <div>
      <StatusActions />
      <List>
        {button("invite", "Invite", <ShareIcon />, event.join_code)}
        {link("players", "Teams", <UsersIcon />, teams.length)}
        {link("bars", "Route", <RouteIcon />, bars.length)}
        {link("rules", "Penalties", <WarningIcon />, penaltyTypes.length)}
      </List>
      <List className="mt-8">
        {button("details", "Name and date", <EditIcon />)}
        {button("link", "Admin link", <KeyIcon />)}
        {link("log", "Log", <ClockIcon />)}
        {button("delete", "Delete event", <TrashIcon />)}
      </List>
      {sheet === "invite" && <InviteSheet onClose={close} />}
      {sheet === "details" && <DetailsSheet onClose={close} />}
      {sheet === "link" && <AdminLinkSheet onClose={close} />}
      {sheet === "delete" && <DeleteSheet onClose={close} />}
    </div>
  );
}

function RowContent({ icon, label, value }: { icon: ReactNode; label: string; value?: ReactNode }) {
  return (
    <>
      <span className="text-muted">{icon}</span>
      <span className="flex-1">{label}</span>
      {value !== undefined && <span className="tabular text-[15px] text-muted">{value}</span>}
      <ChevronRightIcon size={18} className="text-faint" />
    </>
  );
}
