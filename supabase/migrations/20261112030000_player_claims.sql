-- One device per character: a player can be claimed by exactly one device,
-- and a device can claim exactly one player per event.
-- Clients only see *whether* a player is taken (players.claimed_at);
-- which device holds it (a hashed device token) stays server-side.

alter table public.players add column claimed_at timestamptz;

create table public.player_claims (
  player_id   uuid primary key references public.players (id) on delete cascade,
  event_id    uuid not null references public.events (id) on delete cascade,
  device_hash text not null check (device_hash ~ '^[0-9a-f]{64}$'),
  created_at  timestamptz not null default now(),
  unique (event_id, device_hash)
);

-- Hidden from clients: RLS on, no policy, no grants.
alter table public.player_claims enable row level security;
revoke all on public.player_claims from anon, authenticated;
grant select, insert, update, delete on public.player_claims to service_role;
