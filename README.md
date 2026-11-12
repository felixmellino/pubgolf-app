# Pubgolf-App

Mobile-first Web-App (installierbare PWA) für unseren jährlichen Pubgolf-Abend.

- **Ein Admin** verwaltet das Event (Bars, Teams, Spieler, Strafen), trägt als Einziger alle Scores ein und korrigiert sie.
- **Alle anderen** öffnen den Link/QR-Code, wählen einmalig ihren Charakter („Wer bist du?“) und sehen live Leaderboard, Scorecard, Route und Strafen – rein lesend.
- Admin-Zugang ohne Accounts: Beim Erstellen eines Events wird ein zufälliger Admin-Token erzeugt und einmalig als Admin-Link angezeigt. In der Datenbank liegt nur dessen Hash. Jeder Schreibzugriff wird serverseitig geprüft.

**UI-Sprache:** Englisch.

**Stack:** Next.js 16 (App Router, TypeScript), Tailwind CSS 4, Motion, Supabase (Postgres + Realtime). Läuft auf Vercel oder jedem Node-/Docker-Host.

Anforderungen, Annahmen und Scoring-Regeln: [SPEC.md](SPEC.md).

---

## Funktionen

| Bereich | Was es kann |
| --- | --- |
| Event & Beitritt | Event mit Name und Datum, gespielt wird im Team-Modus. Vorkonfigurierte Spieler (`src/lib/roster.ts`); jedes Gerät wählt einmalig seinen Charakter. |
| Teams | Admin legt Teams an und wählt dabei Farbe und Spieler direkt aus (oder verteilt zufällig). Fotos pro Charakter hochladen. |
| Route | Karte (OpenStreetMap) mit nummerierten Pins und Linie in Routen-Reihenfolge; Admin sucht Bars beim Anlegen per OSM-Suche (Name, Adresse, Position werden übernommen). Admin setzt die aktuelle Bar – alle sehen sie live. |
| Scorecard | Spieler × Bars, nach Teams gruppiert, passt aufs Handy ohne seitliches Scrollen. |
| Enter (Admin) | Eigener Tab: Admin trägt pro Bar Schlucke mit großen +/−-Steppern ein und vergibt Strafen pro Spieler oder Team. |
| Leaderboard | Rangliste nach Schlucken (wenigste gewinnen) mit Balken, Team antippen zeigt die Spieler; Verlaufs-Chart pro Bar – live und animiert. Kein Par. |
| Strafen | Penalty catalog (default: spilled drink +1, fell over +2, threw up +5), penalty king, live ticker. |
| Abschluss | Siegerehrung mit Podium, Konfetti und Statistik. Danach schreibgeschütztes Archiv (Admin kann wieder öffnen). |
| Offline | Zuschauer sehen den letzten Stand weiter. Admin-Eingaben landen in einer lokalen Warteschlange und werden automatisch nachgesendet („ausstehend“ → „synchronisiert“). |
| Audit-Log | Jede Admin-Änderung mit Vorher/Nachher und Zeitstempel. |

## Sicherheitsmodell

- Der Browser bekommt nur den **Anon-Key**. Die Datenbank erlaubt diesem Client per Row Level Security ausschließlich `SELECT`; `INSERT/UPDATE/DELETE` sind zusätzlich per `REVOKE` entzogen.
- Admin-Token-Hashes liegen in `event_secrets` – einer Tabelle ohne jede Policy, für Clients unsichtbar.
- Einzige Teilnehmer-Aktion: `POST /api/events/:id/claim` beansprucht einmalig einen freien Charakter für das Gerät (nur ein Hash des Geräte-Geheimnisses wird gespeichert). Sonst nichts; zurücksetzen kann nur der Admin.
- Alle Schreibzugriffe laufen über `POST /api/events/:id/admin`. Der Handler prüft den Token (SHA-256, `timingSafeEqual`) **bevor** er die Eingabe liest, und schreibt dann mit dem Service-Role-Key, der nur auf dem Server existiert.
- Der Admin-Link wird nach dem Öffnen sofort aus der Adresszeile entfernt, nie vom Service Worker gecacht und mit `Referrer-Policy: no-referrer` ausgeliefert.

**Nachweis:** `npm test` führt u. a. die echten Migrationen in einem In-Process-Postgres (PGlite) aus und versucht als `anon`/`authenticated` auf jeder Tabelle zu schreiben – alles wird abgelehnt. Die API-Tests prüfen, dass Requests ohne, mit falschem oder fremdem Token mit 401/403 enden und die Datenbank nicht berühren.

---

## Lokal starten

Voraussetzung: Node.js ≥ 20 (empfohlen 24).

```bash
npm install
cp .env.example .env.local   # Werte eintragen (siehe unten)
npm run dev
```

Die App läuft unter <http://localhost:3000>.

### Ohne Supabase ausprobieren (Mock)

Für schnelles lokales Testen gibt es einen Mini-Ersatz für die Supabase-REST-API, der die echten Migrationen in PGlite ausführt:

```bash
npm run mock:supabase        # Terminal 1: http://127.0.0.1:54321, Daten in .pglite-dev/
npm run dev                  # Terminal 2
```

`.env.local` dafür:

```
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
NEXT_PUBLIC_SUPABASE_ANON_KEY=mock
SUPABASE_SERVICE_ROLE_KEY=mock
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

Der Mock prüft keine Keys (also auch kein RLS) und hat kein Realtime – die App aktualisiert dann alle 5 Sekunden per Polling. Nur für die Entwicklung, nie öffentlich betreiben.

### Befehle

| Befehl | Zweck |
| --- | --- |
| `npm run dev` | Entwicklungsserver |
| `npm test` | Alle Tests (RLS, API-Auth, Scoring, Offline-Queue, Service Worker, Statistik) |
| `npm run lint` / `npm run typecheck` | ESLint / TypeScript |
| `npm run build` | Produktions-Build (starten siehe „Node direkt“ unten) |

## Umgebungsvariablen

| Variable | Wo sichtbar | Beschreibung |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Browser + Server | Supabase-Projekt-URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Browser + Server | Öffentlicher Anon-/Publishable-Key (nur Lesen, abgesichert per RLS) |
| `SUPABASE_SERVICE_ROLE_KEY` | **nur Server, geheim** | Service-Role-/Secret-Key für admin-geprüfte Schreibzugriffe. Niemals committen, niemals mit `NEXT_PUBLIC_` versehen |
| `NEXT_PUBLIC_APP_URL` | Browser + Server | Öffentliche Basis-URL (Fallback für Links; wird außerdem im User-Agent der OSM-Bar-Suche mitgeschickt – bitte setzen) |
| `EVENT_CREATION_CODE` | nur Server, optional | Wenn gesetzt, braucht man diesen Code, um ein neues Event anzulegen |

Secrets gehören ausschließlich in `.env.local` (per `.gitignore` ausgeschlossen) bzw. in die Umgebungsvariablen des Hostings.

---

## Deployment

### 1. Supabase-Projekt anlegen

1. Auf <https://supabase.com/dashboard> **New project** anlegen (Region z. B. *Central EU (Frankfurt)*), Datenbank-Passwort sicher ablegen.
2. Unter **Project Settings → API Keys** (bzw. **API**) notieren:
   - **Project URL** → `NEXT_PUBLIC_SUPABASE_URL`
   - **anon / publishable** Key → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - **service_role / secret** Key → `SUPABASE_SERVICE_ROLE_KEY`

### 2. Schema einspielen

Die Migrationen liegen versioniert in [`supabase/migrations`](supabase/migrations) und werden in Dateinamen-Reihenfolge eingespielt.

**Variante A – SQL-Editor:** Im Dashboard **SQL Editor → New query**, den Inhalt jeder Datei aus `supabase/migrations` der Reihe nach einfügen und **Run** klicken.

**Variante B – Supabase CLI:**

```bash
npx supabase login
npx supabase link --project-ref <dein-project-ref>
npx supabase db push
```

**Kontrolle:**
- **Database → Publications → `supabase_realtime`**: die Tabellen `events`, `teams`, `players`, `bars`, `scores`, `penalty_types`, `penalty_log` sind aktiviert (macht die Migration).
- **Authentication → Policies**: jede Tabelle hat RLS aktiv und nur eine `SELECT`-Policy; `event_secrets` hat keine.

### 3. Lokal verbinden (optional)

`.env.example` nach `.env.local` kopieren, die drei Supabase-Werte eintragen, `npm run dev`.

### 4. Vercel verbinden

1. Repo nach GitHub pushen (privat).
2. Auf <https://vercel.com/new> das Repo `pubgolf-app` importieren. Framework wird als Next.js erkannt, keine Build-Einstellungen nötig.
3. Unter **Environment Variables** alle Variablen aus der Tabelle eintragen (`NEXT_PUBLIC_APP_URL` = deine Vercel-Domain, z. B. `https://pubgolf-app.vercel.app`). Den Service-Role-Key nur für *Production* (und ggf. *Preview*) setzen.
4. **Deploy**. Jeder Push auf `main` deployt automatisch neu.
5. Test: Event erstellen → Admin-Link sichern → auf einem zweiten Handy per QR beitreten → Score eintragen → das zweite Handy aktualisiert sich innerhalb von 1–2 Sekunden.

### Alternative: eigener Server / Docker

Die App enthält keinen Vercel-spezifischen Code und baut mit `output: "standalone"`.

**Docker:** `NEXT_PUBLIC_*`-Werte werden beim Build eingebettet, daher als Build-Args; der geheime Key kommt erst zur Laufzeit dazu.

```bash
docker build \
  --build-arg NEXT_PUBLIC_SUPABASE_URL=https://xyz.supabase.co \
  --build-arg NEXT_PUBLIC_SUPABASE_ANON_KEY=... \
  --build-arg NEXT_PUBLIC_APP_URL=https://pubgolf.example \
  -t pubgolf-app .

docker run -p 3000:3000 -e SUPABASE_SERVICE_ROLE_KEY=... pubgolf-app
```

**Node direkt:**

```bash
npm ci && npm run build
cp -r public .next/standalone/ && cp -r .next/static .next/standalone/.next/
SUPABASE_SERVICE_ROLE_KEY=... node .next/standalone/server.js
```

Für PWA-Installation und Kamera-QR-Scan muss die App über **HTTPS** erreichbar sein (z. B. hinter Caddy/Traefik).

---

## Projektstruktur

```
src/app/                    Seiten (App Router) und API-Routen
  api/events/…/admin        einziger Schreib-Endpunkt (Admin-Token)
  e/[code]/…                Event: Leaderboard, Scorecard, Enter, Route, Penalties, Admin
src/components/             UI (views/, admin/, ui.tsx, event-provider.tsx)
src/lib/server/             nur Server: Auth, Token, Aktionen, Service-Client
src/lib/                    Scoring, Statistik, Offline-Queue, Typen
supabase/migrations/        SQL-Schema inkl. RLS und Realtime
tests/                      Vitest
public/sw.js                Service Worker
scripts/mock-supabase.mjs   Dev-Mock (PGlite)
```
