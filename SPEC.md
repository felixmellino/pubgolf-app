# Pubgolf-App – Spezifikation

Kurzfassung der Anforderungen plus alle getroffenen Annahmen. Bei Widersprüchen gilt dieses Dokument.

## Ziel

Mobile-first PWA für einen Pubgolf-Abend. Genau ein Admin pro Event verwaltet alles und trägt alle Scores ein. Alle anderen sehen live Leaderboard, Scorecard, Route und Infos – rein lesend.

## Rollen & Sicherheit

| Rolle | Kann | Wie |
| --- | --- | --- |
| Admin | Event, Bars, Teams, Spieler, Strafenkatalog, Scores, Strafen/Boni, Status | Admin-Token im `Authorization: Bearer`-Header an `POST /api/events/:id/admin` |
| Teilnehmer | Lesen, Realtime-Abo, eigenen Charakter auf dem Gerät wählen (lokal, kein Schreibzugriff) | Supabase anon key, RLS = nur `SELECT` |

- Admin-Token: 32 zufällige Bytes (`crypto.randomBytes`), base64url. Gespeichert wird nur `sha256(token)` in `event_secrets` – eine Tabelle ohne jede RLS-Policy, also für anon/authenticated unsichtbar.
- Prüfung: Hash des gesendeten Tokens wird mit `crypto.timingSafeEqual` gegen den gespeicherten Hash des Events verglichen.
- `anon`/`authenticated` haben auf keiner Tabelle `INSERT/UPDATE/DELETE/TRUNCATE` (explizit per `REVOKE` entzogen) und RLS erlaubt nur `SELECT`. Doppelte Absicherung.
- Schreibzugriffe nutzen serverseitig den Service-Role-Key (`server-only`-Modul, nie im Client-Bundle).
- Nachweis: `npm test` prüft (1) gegen echtes Postgres (PGlite) mit dem Migrations-SQL, dass die Rolle `anon` nichts schreiben und keine Token-Hashes lesen kann, und (2) dass die Admin-API ohne/mit falschem Token `401/403` liefert und die Datenbank nicht anfasst.

## Datenmodell

`events`, `event_secrets`, `teams`, `players`, `bars`, `scores`, `penalty_types`, `penalty_log`, `audit_log` – siehe `supabase/migrations`. Das Leaderboard wird nie gespeichert, sondern im Client aus `scores` + `penalty_log` + `bars` berechnet (`src/lib/standings.ts`, getestet).

## Scoring

- Pro Bar und Spieler: Schläge (Schlucke), 1–20.
- Strafen/Boni: Einträge in `penalty_log` mit `strokes` (positiv = Strafe, negativ = Bonus), Ziel ist genau ein Spieler **oder** ein Team, mit Notiz und Zeitstempel. Der Wert wird beim Vergeben kopiert, damit spätere Katalogänderungen alte Einträge nicht verändern.
- Spieler-Gesamt = Σ Schlucke + Σ Strafen − Σ Boni.
- Kein Par mehr (A20): Rangfolge nur nach Gesamt-Schlucken, dann Name. Wenigste Schlucke gewinnen.

## Annahmen (A)

- **A1 Push & Branches:** GitHub CLI ist nicht installiert; der Nutzer pusht selbst (GitHub Desktop). Claude committet nach jeder Phase direkt auf `main`, Feature-Branches/PRs entfallen.
- **A2 Event-Erstellung:** Jeder mit der URL kann ein Event anlegen (betrifft nur das neue Event). Optional schränkt `EVENT_CREATION_CODE` das ein.
- **A3 Beitritt (alt, ersetzt durch A15):** „Teilnehmer geben Namen ein“ widerspricht formal „können keinerlei Daten ändern“. Lösung: Ein eng begrenzter Endpunkt `POST /api/events/:id/join` darf ausschließlich einen neuen Spieler (Name + Emoji) anlegen – nur solange das Event nicht beendet ist und der Admin Self-Join erlaubt (Standard: an). Gibt es den Namen schon, wird kein Datensatz geschrieben, sondern dieser Spieler lokal als „Ich“ gemerkt. Scores, Teams, Strafen usw. bleiben ausschließlich Admin-Sache. Der Admin kann Spieler umbenennen/löschen und Self-Join abschalten.
- **A4 Teams:** Team-Score = Summe aller Schlucke der Mitglieder + Strafen; Rangfolge nach dieser Summe. Während der Admin eine Bar einträgt, kann ein Team kurz „vorne“ liegen, weil seine Einträge noch fehlen. Bei ungleicher Teamgröße warnt der Admin-Bereich.
- **A5 Modus:** Es wird ausschließlich im Team-Modus gespielt. Die Spalte `events.mode` bleibt aus Kompatibilität bestehen und ist immer `teams`.
- **A6 Abschluss:** Ein beendetes Event ist schreibgeschützt (Archiv). Einzige erlaubte Admin-Aktion ist „Event wieder öffnen“, um Fehler zu korrigieren.
- **A7 Offline-Queue:** Gepuffert werden die Feld-Aktionen des Admins (Score setzen, Strafe/Bonus vergeben/löschen, aktuelle Bar setzen). Score-Setzen ist idempotent, Strafen bekommen eine client-seitige UUID (Insert ist idempotent). Verwaltungsaktionen (Bars anlegen etc.) brauchen Verbindung.
- **A8 Realtime:** Jede Änderung löst beim Client ein Neuladen des (kleinen) Event-Snapshots aus, statt einzelne Diffs anzuwenden. Robust und für < 50 Spieler schnell genug.
- **A9 Sichtbarkeit:** Alle Events sind für anon lesbar (wer die UUID/den Code kennt, sieht es). Das Audit-Log ist ebenfalls lesbar – Transparenz unter Freunden.
- **A10 Audit-Log:** Jede Admin-Schreibaktion schreibt einen Eintrag mit `action`, Ziel und Vorher/Nachher-Werten.
- **A12 Realtime-Fallback:** Ist die Realtime-Verbindung nicht aufgebaut, pollt der Client alle 5 s (sonst alle 30 s als Sicherheitsnetz). So bleibt „innerhalb weniger Sekunden“ auch ohne WebSocket erfüllt.
- **A13 Lokaler Mock:** `scripts/mock-supabase.mjs` ersetzt Supabase für lokales Durchklicken (PGlite + echte Migrationen). Kein Auth/RLS, kein Realtime – nur Entwicklung.
- **A14 Optimistische Anzeige:** Admin-Eingaben erscheinen sofort (lokal überlagert) und werden durch den Server-Stand ersetzt, sobald ein danach geladener Snapshot eintrifft.
- **A15 Charaktere:** Jedes neue Event startet mit den vorkonfigurierten Spielern aus `src/lib/roster.ts` (Felix, Kreuzer, Alanay, Ben, Peter, Konip, Philipp, Ninian, Louis, Max). Beim ersten Öffnen wählt jede Person einmalig „Wer bist du?“; gespeichert wird der Name im localStorage des Geräts und gilt auch für spätere Events. Teilnehmer haben damit **keinen einzigen Schreib-Endpunkt** mehr (Self-Join entfernt). Der Admin kann weitere Spieler anlegen. Fotos kommen später über `image` in `roster.ts`.
- **A16 Teams anlegen:** Beim Anlegen/Bearbeiten eines Teams wählt der Admin Farbe und Spieler direkt aus. Ein Spieler kann nur in einem Team sein; wird er gewählt, wechselt er aus seinem alten Team.
- **A17 Strafen:** Standardkatalog: Spilled drink +1, Fell over +2, Threw up +5. Weitere legt der Admin jederzeit an. Der Info-Tab (Regeln, Hinweise, Notfallnummer) ist entfallen und durch den Strafen-Tab ersetzt (Katalog, Strafenkönig, Ticker). Die alten Spalten bleiben ungenutzt in der Datenbank.
- **A19 Sprache & Tabs:** Die App-Oberfläche ist komplett auf Englisch. Score-Eingabe ist ein eigener Admin-Tab („Enter“, mittig in der Navigation); der Scorecard-Tab zeigt nur noch die Karte. Strafen-Tab heißt „Penalties“ (URL `/penalties`).
- **A22 Ein Gerät pro Charakter:** Jeder Charakter kann nur von genau einem Gerät gewählt werden, und jedes Gerät wählt pro Event genau einen. Das Gerät erzeugt ein zufälliges Geräte-Geheimnis (localStorage); der Server speichert nur dessen Hash in `player_claims` (für Clients unsichtbar). Clients sehen nur `players.claimed_at` („vergeben“). Einziger Teilnehmer-Schreibzugriff: `POST /api/events/:id/claim` – vergibt ausschließlich einen freien Charakter. Wechseln kann nur der Admin (Spieler bearbeiten → Reset). In späteren Events wird der zuletzt gewählte Name automatisch beansprucht, falls frei.
- **A23 Fotos:** Der Admin kann pro Charakter ein Foto hochladen (Admin → Teams → Spieler antippen). Das Handy schneidet es quadratisch zu und verkleinert es auf 320 px (JPEG), gespeichert in `player_photos` (für Clients unsichtbar), ausgeliefert über `/api/players/:id/photo?v=<version>` mit dauerhaftem Cache. `players.photo_version` ist öffentlich und dient als Cache-Buster.
- **A24 Scorecard:** Zeilen = Spieler (nach Team gruppiert), Spalten = Bars + Total. Passt bis ca. 8 Bars ohne seitliches Scrollen; darüber scrollt nur die Tabelle, die Namensspalte bleibt deckend fixiert.
- **A25 Karten (OpenStreetMap):** Bars haben optionale Koordinaten (`bars.lat/lng`). Admin sucht Bars im Bar-Formular; die Suche läuft über `POST /api/events/:id/places` (nur mit Admin-Token), zuerst Photon, bei Ausfall Nominatim – nur auf Knopfdruck (Nominatim-Richtlinie: keine Live-Vorschläge, max. 1 Anfrage/s), mit 10-Minuten-Cache und identifizierendem User-Agent (nutzt `NEXT_PUBLIC_APP_URL`). Route-Tab zeigt eine MapLibre-Karte mit OpenFreeMap-Vektorkacheln (Stil „Positron“, Daten © OpenStreetMap; kostenlos, ohne Schlüssel, ausdrücklich für Apps), nummerierten Pins und gestrichelter Linie in Routen-Reihenfolge. Die OSM-eigenen Kachelserver werden nicht genutzt (sie blockieren Apps). Der MapLibre-Worker wird vor dev/build nach `public/vendor/` kopiert. „Open map“ öffnet Google/Apple Maps an den Koordinaten.
- **A20 Kein Par:** Par wurde komplett aus Oberfläche und Wertung entfernt (die DB-Spalte `bars.par` bleibt ungenutzt mit Standardwert). Statistiken: schnellstes Loch, meiste Strafen/Boni, härteste Bar (Ø Schlucke), Schlucke gesamt.
- **A21 Ruhigeres Layout:** Leaderboard = eine Rangliste (Team antippen zeigt Spieler) + kompakter Verlauf-Chart; kleinere, leichtere Schrift app-weit.
- **A18 Design:** Hell (weiß/hellgrau), Ink-Typografie, eine Signaturfarbe (Lime) für Aktionen, sechs Teamfarben in fester Reihenfolge (mit dem Dataviz-Validator auf Farbfehlsichtigkeit geprüft). Farbe steht nie allein: Teamnamen bzw. Initialen sind immer sichtbar.
- **A11 Rate-Limiting:** Keins. Admin-Tokens haben 256 Bit Entropie, Brute-Force ist ausgeschlossen. Self-Join ist begrenzt (Namenslänge, max. 100 Spieler pro Event).

## Phasen

- (a) Setup, Datenmodell, RLS, Admin-Token-Auth mit Tests
- (b) Event erstellen, Beitritt, Spieler, Teams
- (c) Bars, Scorecard, Live-Leaderboard
- (d) Info-Screen mit Strafenkatalog
- (e) Offline-Queue + PWA
- (f) Abschluss / Siegerehrung
- (g) Politur, Deploy-Doku (Vercel-Deploy selbst erfolgt durch den Nutzer, siehe README)
- Phase 2 (später): Challenges/Minispiele, Aktivitäts-Feed, Fotos, Ergebnis-Karte, Jahresarchiv
