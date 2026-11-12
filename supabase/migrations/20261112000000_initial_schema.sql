-- Pubgolf initial schema.
-- Security model: clients (anon/authenticated) may only SELECT. All writes go
-- through server-side handlers using the service role, which bypasses RLS.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.events (
  id               uuid primary key default gen_random_uuid(),
  name             text not null check (char_length(name) between 1 and 80),
  event_date       date not null,
  join_code        text not null unique check (join_code ~ '^[A-Z0-9]{6}$'),
  mode             text not null default 'both' check (mode in ('teams', 'solo', 'both')),
  status           text not null default 'setup' check (status in ('setup', 'live', 'finished')),
  allow_self_join  boolean not null default true,
  current_bar_id   uuid,
  rules_text       text not null default '',
  hints_text       text not null default '',
  emergency_number text not null default '',
  started_at       timestamptz,
  finished_at      timestamptz,
  created_at       timestamptz not null default now()
);

-- Secrets are kept out of the readable events table. This table has RLS
-- enabled and no policies, so it is invisible to anon/authenticated.
create table public.event_secrets (
  event_id         uuid primary key references public.events (id) on delete cascade,
  admin_token_hash text not null unique check (admin_token_hash ~ '^[0-9a-f]{64}$'),
  created_at       timestamptz not null default now()
);

create table public.teams (
  id         uuid primary key default gen_random_uuid(),
  event_id   uuid not null references public.events (id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 40),
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
create index teams_event_idx on public.teams (event_id);

create table public.players (
  id         uuid primary key default gen_random_uuid(),
  event_id   uuid not null references public.events (id) on delete cascade,
  team_id    uuid references public.teams (id) on delete set null,
  name       text not null check (char_length(name) between 1 and 30),
  emoji      text not null default '' check (char_length(emoji) <= 8),
  created_at timestamptz not null default now()
);
create index players_event_idx on public.players (event_id);
create unique index players_event_name_uniq on public.players (event_id, lower(name));

create table public.bars (
  id         uuid primary key default gen_random_uuid(),
  event_id   uuid not null references public.events (id) on delete cascade,
  position   int not null,
  name       text not null check (char_length(name) between 1 and 60),
  address    text not null default '',
  maps_url   text not null default '' check (maps_url = '' or maps_url ~* '^https?://'),
  par        int not null default 3 check (par between 1 and 20),
  drink      text not null default '',
  note       text not null default '',
  created_at timestamptz not null default now()
);
create index bars_event_idx on public.bars (event_id, position);

alter table public.events
  add constraint events_current_bar_fk
  foreign key (current_bar_id) references public.bars (id) on delete set null;

create table public.scores (
  id         uuid primary key default gen_random_uuid(),
  event_id   uuid not null references public.events (id) on delete cascade,
  bar_id     uuid not null references public.bars (id) on delete cascade,
  player_id  uuid not null references public.players (id) on delete cascade,
  strokes    int not null check (strokes between 1 and 20),
  updated_at timestamptz not null default now(),
  unique (bar_id, player_id)
);
create index scores_event_idx on public.scores (event_id);

create table public.penalty_types (
  id          uuid primary key default gen_random_uuid(),
  event_id    uuid not null references public.events (id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 60),
  strokes     int not null check (strokes between -10 and 10 and strokes <> 0),
  description text not null default '',
  sort_order  int not null default 0,
  created_at  timestamptz not null default now()
);
create index penalty_types_event_idx on public.penalty_types (event_id);

-- Applied penalties/bonuses. Values are copied from the catalog at the time
-- they are given so later catalog edits don't rewrite history.
create table public.penalty_log (
  id              uuid primary key default gen_random_uuid(),
  event_id        uuid not null references public.events (id) on delete cascade,
  penalty_type_id uuid references public.penalty_types (id) on delete set null,
  player_id       uuid references public.players (id) on delete cascade,
  team_id         uuid references public.teams (id) on delete cascade,
  bar_id          uuid references public.bars (id) on delete set null,
  label           text not null check (char_length(label) between 1 and 60),
  strokes         int not null check (strokes between -10 and 10 and strokes <> 0),
  note            text not null default '',
  created_at      timestamptz not null default now(),
  check ((player_id is null) <> (team_id is null))
);
create index penalty_log_event_idx on public.penalty_log (event_id);

create table public.audit_log (
  id         bigint generated always as identity primary key,
  event_id   uuid not null references public.events (id) on delete cascade,
  action     text not null,
  entity     text not null,
  entity_id  text,
  before     jsonb,
  after      jsonb,
  created_at timestamptz not null default now()
);
create index audit_log_event_idx on public.audit_log (event_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Privileges: clients may read, never write (defense in depth on top of RLS)
-- ---------------------------------------------------------------------------

revoke insert, update, delete, truncate, references, trigger
  on all tables in schema public from anon, authenticated;
revoke usage on all sequences in schema public from anon, authenticated;
revoke all on public.event_secrets from anon, authenticated;

-- Future tables created by the migration role default to read-only for clients.
alter default privileges in schema public
  revoke insert, update, delete, truncate, references, trigger on tables from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Row level security: SELECT only for clients
-- ---------------------------------------------------------------------------

alter table public.events        enable row level security;
alter table public.event_secrets enable row level security;
alter table public.teams         enable row level security;
alter table public.players       enable row level security;
alter table public.bars          enable row level security;
alter table public.scores        enable row level security;
alter table public.penalty_types enable row level security;
alter table public.penalty_log   enable row level security;
alter table public.audit_log     enable row level security;

create policy "public read" on public.events        for select to anon, authenticated using (true);
create policy "public read" on public.teams         for select to anon, authenticated using (true);
create policy "public read" on public.players       for select to anon, authenticated using (true);
create policy "public read" on public.bars          for select to anon, authenticated using (true);
create policy "public read" on public.scores        for select to anon, authenticated using (true);
create policy "public read" on public.penalty_types for select to anon, authenticated using (true);
create policy "public read" on public.penalty_log   for select to anon, authenticated using (true);
create policy "public read" on public.audit_log     for select to anon, authenticated using (true);
-- event_secrets: intentionally no policy.

-- ---------------------------------------------------------------------------
-- Realtime (read-only broadcast of row changes, filtered by RLS)
-- ---------------------------------------------------------------------------

alter table public.events        replica identity full;
alter table public.teams         replica identity full;
alter table public.players       replica identity full;
alter table public.bars          replica identity full;
alter table public.scores        replica identity full;
alter table public.penalty_types replica identity full;
alter table public.penalty_log   replica identity full;

alter publication supabase_realtime add table
  public.events, public.teams, public.players, public.bars,
  public.scores, public.penalty_types, public.penalty_log;
