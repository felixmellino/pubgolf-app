@AGENTS.md

# Pubgolf-App

Mobile-first PWA for a pub golf night. One admin per event writes everything; everyone else is read-only. Full requirements and assumptions: `SPEC.md`.

## Commands

- `npm run dev` – dev server on :3000 (needs `.env.local`, see `.env.example`)
- `npm test` – vitest: RLS tests against PGlite + admin API auth tests + standings logic
- `npm run lint` / `npm run typecheck` / `npm run build`

## Conventions

- UI text: German. Code, identifiers, comments: English.
- All writes go through `POST /api/events/[eventId]/admin` (admin token) or `POST /api/events/[eventId]/join` (self-join only). Never write from the browser with the anon key; RLS forbids it anyway.
- Server-only code lives in `src/lib/server/` and imports `server-only`. The service role key must never reach client code or a `NEXT_PUBLIC_` variable.
- New tables: add a migration in `supabase/migrations/`, enable RLS, add a select-only policy, revoke writes from `anon`/`authenticated`, add to the `supabase_realtime` publication, and extend `tests/rls.test.ts`.
- Standings are always derived (`src/lib/standings.ts`), never stored.
- Design: dark only, one accent color (`--accent`, amber). Scores use tabular monospace. Tap targets ≥ 48px.

## Git

- User pushes themselves (no `gh` CLI). Commit on `main` after each phase; check the staged diff for secrets before every commit.
- Never commit `.env*` other than `.env.example`.
