@AGENTS.md

# Pubgolf-App

Mobile-first PWA for a pub golf night. One admin per event writes everything; everyone else is read-only. Full requirements and assumptions: `SPEC.md`.

## Commands

- `npm run dev` – dev server on :3000 (needs `.env.local`, see `.env.example`)
- `npm test` – vitest: RLS tests against PGlite + admin API auth tests + standings logic
- `npm run lint` / `npm run typecheck` / `npm run build`

## Conventions

- Everything in English: UI text, code, identifiers, comments.
- All writes go through `POST /api/events/[eventId]/admin` (admin token). The only participant write is `POST /api/events/[eventId]/claim` (claim a free character for this device, one per device per event). Never write from the browser with the anon key; RLS forbids it anyway.
- Server-only code lives in `src/lib/server/` and imports `server-only`. The service role key must never reach client code or a `NEXT_PUBLIC_` variable.
- New tables: add a migration in `supabase/migrations/`, enable RLS, add a select-only policy, revoke writes from `anon`/`authenticated`, add to the `supabase_realtime` publication, and extend `tests/rls.test.ts`.
- Standings are always derived (`src/lib/standings.ts`), never stored. Teams rank by average sips per player over complete bars only; a score of `0` means "not playing" (SPEC A26/A27).
- Design: white page, ink type, one font (Figtree), deep green `--color-accent` for actions and the current bar (always with white `--color-accent-ink`), team colors from `src/lib/teams.ts` (fixed order, never color alone). Edge-to-edge `List` with hairlines; tinted `Card` only when something needs a frame. Tap targets ≥ 48px.
- Text: as little as possible. No subtitles, hints or footnotes that repeat what the screen shows; the game rules live only in `src/components/rules.tsx`.
- Structure: the header shows the page title, so views don't repeat it. The bottom bar has the same four tabs for everyone (Teams, Scorecard, Route, Ranking), plus the admin's + in the middle, which also gives penalties. The penalty list (`/penalties`) opens from the avatar sheet. `/e/CODE` only forwards: Teams until everyone has a team, then Scorecard, Awards at the end. Settings is one list (`/admin`); its sub-pages are `/admin?s=…` (`src/lib/admin-sections.ts`), and route and penalties link there from their own page.
- Players come from `src/lib/roster.ts`; play is team-only.

## Git

- User pushes themselves (no `gh` CLI). Commit on `main` after each phase; check the staged diff for secrets before every commit.
- Never commit `.env*` other than `.env.example`.
