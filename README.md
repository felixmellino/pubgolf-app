# Pubgolf-App

Mobile-first Web-App (installierbare PWA) für unseren jährlichen Pubgolf-Abend.

- **Ein Admin** verwaltet das Event (Bars, Teams, Strafen), trägt als Einziger alle Scores ein und korrigiert sie.
- **Alle anderen** treten per Link/QR/Code bei und sehen live Leaderboard, Route und Regeln – rein lesend.
- Admin-Zugang ohne Accounts: Beim Erstellen eines Events wird ein zufälliger Admin-Token erzeugt und einmalig als Admin-Link angezeigt. In der Datenbank liegt nur dessen Hash. Alle Schreibzugriffe werden serverseitig geprüft.

**Stack:** Next.js (App Router, TypeScript), Tailwind CSS, Supabase (Postgres + Realtime). Läuft auf Vercel oder jedem Node-/Docker-Host.

> Status: Projektgerüst (Phase 0). Features folgen in den nächsten Phasen.

---

## Lokal starten

Voraussetzungen: Node.js ≥ 20, ein Supabase-Projekt (siehe unten).

```bash
npm install
cp .env.example .env.local   # Werte eintragen
npm run dev
```

Danach läuft die App unter <http://localhost:3000>.

## Umgebungsvariablen

| Variable | Wo sichtbar | Beschreibung |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Browser + Server | Supabase-Projekt-URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Browser + Server | Öffentlicher Anon-/Publishable-Key (nur Lesen, abgesichert per RLS) |
| `SUPABASE_SERVICE_ROLE_KEY` | **nur Server, geheim** | Für serverseitige, admin-geprüfte Schreibzugriffe. Niemals committen, niemals mit `NEXT_PUBLIC_` versehen |
| `NEXT_PUBLIC_APP_URL` | Browser + Server | Öffentliche Basis-URL für Beitritts-Links, QR-Codes und Admin-Link |
| `EVENT_CREATION_CODE` | nur Server, optional | Wenn gesetzt, braucht man diesen Code, um ein neues Event anzulegen |

Secrets gehören ausschließlich in `.env.local` (lokal, per `.gitignore` ausgeschlossen) bzw. in die Umgebungsvariablen des Hostings.

## Deployment

### 1. Supabase-Projekt anlegen

1. Auf <https://supabase.com> ein neues Projekt erstellen (Region z. B. Frankfurt, `eu-central-1`).
2. Unter **Project Settings → API** die Werte für `Project URL`, `anon`/`publishable` Key und `service_role`/`secret` Key notieren.

### 2. Datenbank-Schema einspielen

Alle Migrationen liegen versioniert in [`supabase/migrations`](supabase/migrations) und werden in Dateinamen-Reihenfolge eingespielt.

**Variante A – SQL-Editor (am einfachsten):** Im Supabase-Dashboard **SQL Editor** öffnen und den Inhalt jeder Datei aus `supabase/migrations` der Reihe nach ausführen.

**Variante B – Supabase CLI:**

```bash
npx supabase login
npx supabase link --project-ref <dein-project-ref>
npx supabase db push
```

### 3. Umgebungsvariablen eintragen

Lokal: `.env.example` nach `.env.local` kopieren und ausfüllen. Für Vercel siehe nächster Schritt.

### 4. Vercel verbinden

1. Auf <https://vercel.com/new> das GitHub-Repo `pubgolf-app` importieren (Framework wird automatisch als Next.js erkannt).
2. Unter **Environment Variables** alle Variablen aus der Tabelle oben eintragen (`NEXT_PUBLIC_APP_URL` = deine Vercel-Domain, z. B. `https://pubgolf-app.vercel.app`).
3. **Deploy** klicken. Jeder Push auf `main` löst danach automatisch ein neues Deployment aus.

### Alternative: eigener Server / Docker

Die App enthält keinen Vercel-spezifischen Code und baut mit `output: "standalone"`.

**Node direkt:**

```bash
npm ci && npm run build
node .next/standalone/server.js   # vorher public/ und .next/static/ neben server.js kopieren, oder Docker nutzen
```

**Docker:** `NEXT_PUBLIC_*`-Werte werden beim Build eingebettet, daher als Build-Args übergeben; der geheime Key kommt erst zur Laufzeit dazu.

```bash
docker build \
  --build-arg NEXT_PUBLIC_SUPABASE_URL=https://xyz.supabase.co \
  --build-arg NEXT_PUBLIC_SUPABASE_ANON_KEY=... \
  --build-arg NEXT_PUBLIC_APP_URL=https://pubgolf.example \
  -t pubgolf-app .

docker run -p 3000:3000 -e SUPABASE_SERVICE_ROLE_KEY=... pubgolf-app
```

## Projektstruktur

```
src/app/              Next.js App Router (Seiten, Server Actions, API-Routen)
supabase/migrations/  SQL-Migrationen (Schema, RLS-Policies)
Dockerfile            Container-Build für Nicht-Vercel-Hosts
.env.example          Vorlage für Umgebungsvariablen (ohne echte Werte)
```
