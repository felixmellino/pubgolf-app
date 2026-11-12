"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { joinEvent } from "@/lib/admin-api";
import { NotFoundError, findEventByCode } from "@/lib/snapshot";
import { formatEventDate } from "@/lib/format";
import { getMe, setLastEvent, setMe } from "@/lib/storage";
import { getBrowserDb } from "@/lib/supabase-browser";
import type { EventRow, PlayerRow } from "@/lib/types";
import { Avatar, Button, Card, Field, cx } from "../ui";

const EMOJIS = ["🍺", "🍻", "🥂", "🍷", "🍹", "🥃", "🧃", "⛳", "🦊", "🐻", "🐸", "🦉", "🐙", "🦄", "🌵", "🔥", "⭐", "🎩"];

export function JoinView({ code }: { code: string }) {
  const router = useRouter();
  const [event, setEvent] = useState<EventRow | null>(null);
  const [players, setPlayers] = useState<PlayerRow[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "not-found" | "error">("loading");
  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const db = getBrowserDb();
        const ev = await findEventByCode(db, code);
        const { data } = await db.from("players").select("*").eq("event_id", ev.id).order("name");
        setEvent(ev);
        setPlayers((data as PlayerRow[]) ?? []);
        setState("ready");
        setLastEvent(code);
        // Already joined on this device → straight to the leaderboard.
        if (getMe(ev.id)) router.replace(`/e/${code}`);
      } catch (err) {
        setState(err instanceof NotFoundError ? "not-found" : "error");
        setError((err as Error).message);
      }
    })();
  }, [code, router]);

  function choose(playerId: string) {
    if (!event) return;
    setMe(event.id, playerId);
    router.push(`/e/${code}`);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!event) return;
    setBusy(true);
    setError(null);
    try {
      const res = await joinEvent(event.id, { name: name.trim(), emoji });
      choose(res.player.id);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  if (state === "loading") {
    return <main className="flex min-h-dvh items-center justify-center"><span className="size-2 animate-pulse rounded-full bg-accent" /></main>;
  }
  if (state !== "ready" || !event) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-sm flex-col items-center justify-center gap-4 px-6 text-center">
        <h1 className="font-display text-2xl font-semibold">{state === "not-found" ? "Code unbekannt" : "Keine Verbindung"}</h1>
        <p className="text-muted">{state === "not-found" ? <>Zum Code <span className="tabular text-text">{code}</span> gibt es kein Event.</> : error}</p>
        <Link href="/" className="text-accent">Zur Startseite</Link>
      </main>
    );
  }

  const canJoin = event.allow_self_join && event.status !== "finished";
  const dateLabel = formatEventDate(event.event_date, { weekday: "long", day: "numeric", month: "long" });

  return (
    <main className="mx-auto w-full max-w-md px-6 pb-12 pt-[max(3rem,env(safe-area-inset-top))]">
      <p className="text-[13px] text-muted">{dateLabel}</p>
      <h1 className="mb-8 font-display text-[32px] font-semibold leading-tight tracking-tight">{event.name}</h1>

      {canJoin && (
        <form onSubmit={submit} className="space-y-5">
          <Field label="Dein Name" placeholder="z. B. Alex" value={name} onChange={(e) => setName(e.target.value)} maxLength={30} autoComplete="given-name" required />
          <div>
            <p className="mb-2 text-[13px] text-muted">Avatar (optional)</p>
            <div className="grid grid-cols-6 gap-2">
              <button
                type="button"
                onClick={() => setEmoji("")}
                aria-pressed={emoji === ""}
                className={cx("flex aspect-square items-center justify-center rounded-xl border text-sm", emoji === "" ? "border-accent/70 bg-accent-soft" : "border-line bg-surface")}
              >
                <Avatar name={name || "?"} size={30} />
              </button>
              {EMOJIS.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => setEmoji(em)}
                  aria-pressed={emoji === em}
                  aria-label={`Avatar ${em}`}
                  className={cx("flex aspect-square items-center justify-center rounded-xl border text-2xl", emoji === em ? "border-accent/70 bg-accent-soft" : "border-line bg-surface")}
                >
                  {em}
                </button>
              ))}
            </div>
          </div>
          {error && <p className="text-sm text-danger">{error}</p>}
          <Button type="submit" variant="primary" block disabled={busy || !name.trim()}>
            {busy ? "Trete bei…" : "Mitspielen"}
          </Button>
        </form>
      )}

      {players.length > 0 && (
        <div className="mt-10">
          <p className="mb-2 text-[13px] text-muted">{canJoin ? "Schon eingetragen? Wähle dich aus" : "Wähle dich aus"}</p>
          <Card className="divide-y divide-line">
            {players.map((p) => (
              <button key={p.id} type="button" onClick={() => choose(p.id)} className="flex min-h-14 w-full items-center gap-3 px-4 text-left active:bg-surface-2">
                <Avatar name={p.name} emoji={p.emoji} size={32} />
                <span className="flex-1 truncate">{p.name}</span>
              </button>
            ))}
          </Card>
        </div>
      )}

      {!canJoin && players.length === 0 && (
        <p className="text-muted">{event.status === "finished" ? "Das Event ist beendet." : "Spieler werden vom Admin eingetragen."}</p>
      )}

      <Link href={`/e/${code}`} className="mt-8 flex min-h-12 items-center justify-center text-[15px] text-muted active:text-text">
        Nur zuschauen
      </Link>
    </main>
  );
}
