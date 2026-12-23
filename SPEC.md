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

- Pro Bar und Spieler: Schläge (Schlucke), 1–20. `0` bedeutet „spielt hier nicht“ (A27).
- Strafen/Boni: Einträge in `penalty_log` mit `strokes` (positiv = Strafe, negativ = Bonus), Ziel ist genau ein Spieler **oder** ein Team, mit Notiz und Zeitstempel. Der Wert wird beim Vergeben kopiert, damit spätere Katalogänderungen alte Einträge nicht verändern.
- Spieler-Gesamt = Σ Schlucke + Σ Strafen − Σ Boni.
- Team-Score = Durchschnitt pro Spieler (A26), nur über vollständige Bars. Wenigste Schlucke gewinnen. Kein Par (A20).

## Annahmen (A)

- **A1 Push & Branches:** GitHub CLI ist nicht installiert; der Nutzer pusht selbst (GitHub Desktop). Claude committet nach jeder Phase direkt auf `main`, Feature-Branches/PRs entfallen.
- **A2 Event-Erstellung:** Jeder mit der URL kann ein Event anlegen (betrifft nur das neue Event). Optional schränkt `EVENT_CREATION_CODE` das ein.
- **A3 Beitritt (alt, ersetzt durch A15):** „Teilnehmer geben Namen ein“ widerspricht formal „können keinerlei Daten ändern“. Lösung: Ein eng begrenzter Endpunkt `POST /api/events/:id/join` darf ausschließlich einen neuen Spieler (Name + Emoji) anlegen – nur solange das Event nicht beendet ist und der Admin Self-Join erlaubt (Standard: an). Gibt es den Namen schon, wird kein Datensatz geschrieben, sondern dieser Spieler lokal als „Ich“ gemerkt. Scores, Teams, Strafen usw. bleiben ausschließlich Admin-Sache. Der Admin kann Spieler umbenennen/löschen und Self-Join abschalten.
- **A4 Teams (ersetzt durch A26):** Früher Summe aller Schlucke der Mitglieder.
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
- **A24 Scorecard:** Zeilen = Spieler (nach Team gruppiert), Spalten = Bars + Total. Ab 7 Bars engere Spalten ohne Avatare, sodass 9 Bars auf ein 375-px-Handy passen; darüber scrollen nur die Bars, Name und Total bleiben deckend fixiert.
- **A25 Karten (OpenStreetMap):** Bars haben optionale Koordinaten (`bars.lat/lng`). Admin sucht Bars im Bar-Formular; die Suche läuft über `POST /api/events/:id/places` (nur mit Admin-Token), zuerst Photon, bei Ausfall Nominatim – nur auf Knopfdruck (Nominatim-Richtlinie: keine Live-Vorschläge, max. 1 Anfrage/s), mit 10-Minuten-Cache und identifizierendem User-Agent (nutzt `NEXT_PUBLIC_APP_URL`). Route-Tab zeigt eine MapLibre-Karte mit OpenFreeMap-Vektorkacheln (Stil „Positron“, Daten © OpenStreetMap; kostenlos, ohne Schlüssel, ausdrücklich für Apps), nummerierten Pins und gestrichelter Linie in Routen-Reihenfolge. Die OSM-eigenen Kachelserver werden nicht genutzt (sie blockieren Apps). Der MapLibre-Worker wird vor dev/build nach `public/vendor/` kopiert. „Open map“ öffnet Google/Apple Maps an den Koordinaten.
- **A20 Kein Par:** Par wurde komplett aus Oberfläche und Wertung entfernt (die DB-Spalte `bars.par` bleibt ungenutzt mit Standardwert). Statistiken: schnellstes Loch, meiste Strafen/Boni, härteste Bar (Ø Schlucke), Schlucke gesamt.
- **A21 Ruhigeres Layout:** Leaderboard = eine Rangliste (Team antippen zeigt Spieler) + kompakter Verlauf-Chart; kleinere, leichtere Schrift app-weit.
- **A18 Design:** Hell (weiß/hellgrau), Ink-Typografie, eine Signaturfarbe (Lime) für Aktionen, sechs Teamfarben in fester Reihenfolge (mit dem Dataviz-Validator auf Farbfehlsichtigkeit geprüft). Farbe steht nie allein: Teamnamen bzw. Initialen sind immer sichtbar.
- **A26 Faire Teamwertung:** Pro Bar zählt der Durchschnitt der Schlucke derer, die dort gespielt haben; Strafen/Boni werden durch die Teamgröße geteilt. Eine Bar zählt erst, wenn jeder Spieler mit Team einen Eintrag hat (Schlucke oder „spielt nicht“). Unvollständige Bars werden im Leaderboard, beim Weitergehen und beim Beenden mit den fehlenden Namen angezeigt. Setzt ein ganzes Team eine Bar aus, bekommt es dort den Durchschnitt aller. Anzeige auf max. 2 Nachkommastellen.
- **A27 Nicht dabei:** Admin tippt in „Enter“ auf den Namen → „Skip this bar“ oder „Out for the night“ (füllt nur leere Bars ab hier). Gespeichert als Score `0`.
- **A28 Zugang:** iPhones trennen Safari und die installierte App; darum zeigt die Charakterwahl in Safari zuerst den Installationshinweis samt Code. Auf der Startseite lässt sich der Admin-Link einfügen („I’m the admin“). „Just watching“ öffnet das Event ohne Charakter (nur lokal gespeichert).
- **A29 Ablauf-Details:** „Finish event“ gibt es auch in „Enter“ an der letzten Bar; Beenden ist gesperrt, solange Einträge ungesendet sind. Route blendet erledigte Bars während des Events ein-/ausklappbar aus. „How it works“ (Leaderboard, Charakterwahl) erklärt die Regeln kurz.
- **A30 Oberfläche:** So wenig Text wie möglich. Untere Leiste: Ranking, Scorecard, Route, Penalties, für den Admin zusätzlich „+“ in der Mitte. Einstellungen liegen hinter dem Icon oben rechts, Regeln und Eventwechsel hinter dem eigenen Avatar. Die Regeln stehen außerdem im Ranking, bis die erste Bar zählt. Der Verbindungsstatus erscheint nur bei Problemen (offline, ungesendete Einträge). Ersetzt abweichende Angaben in A24/A29.
- **A31 Auslosung statt Ranking:** Der Ranking-Tab entfällt (die Scorecard zeigt alle Scores). Stattdessen gibt es „Teams“ mit einem Glücksrad: Der Admin dreht, der Server zieht zufällig einen Spieler ohne Team (`drawPlayer`) und füllt die Teams der Reihe nach. Die Teamgröße ist am Rad einstellbar (Standard 2); ein einzelner Rest kommt ins letzte Team, ab zwei Übrigen gibt es ein kleineres Team. Alle Handys zeigen dieselbe Ziehung. Nichts ist danach fix: Team antippen ändert Name, Farbe und Spieler, „Draw again“ entfernt alle Teams (Schlucke bleiben, Team-Strafen nicht), und in der Scorecard führt jeder Wert für den Admin zum Eintragen. Ersetzt das frühere Mischen.
- **A33 Ranking wieder da:** Der Penalties-Tab weicht einem schlichten „Ranking“: Teams mit Platz, Mitgliedern, Gesamtschlucken und Schlucken pro Spieler (danach wird sortiert; beides über dieselben vollständigen Bars plus Strafen), sonst nichts (nach dem Ende stehen dort die Awards). Strafen vergibt der Admin unter „+“ (Button „Penalty“ oder „···“ am Namen/Team). Strafenliste und Verlauf öffnen alle über den eigenen Avatar. Ersetzt den Wegfall des Rankings in A31.
- **A32 Spontane Route:** Die Scorecard zeigt Barnamen statt Nummern. Beim Eintragen ist neben den Bars immer ein „+“ für eine neue Bar; an der letzten Bar steht „Next bar“ neben „Finish event“. Fehlt an der bisherigen Bar kein Score, wird die neue sofort zur aktuellen.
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
