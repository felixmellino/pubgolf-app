-- Team-only play and team colors.
-- Teams get one of a fixed, colorblind-checked palette (see src/lib/teams.ts).

alter table public.teams
  add column color text not null default 'blue'
  check (color in ('blue', 'orange', 'aqua', 'yellow', 'magenta', 'violet'));

-- Every event is played in team mode; participants no longer self-register
-- (they pick their preconfigured character on their device instead).
update public.events set mode = 'teams', allow_self_join = false;
alter table public.events alter column mode set default 'teams';
alter table public.events alter column allow_self_join set default false;

-- Column-level grants follow the table grants; re-assert read-only for clients.
revoke insert, update, delete on public.teams from anon, authenticated;
