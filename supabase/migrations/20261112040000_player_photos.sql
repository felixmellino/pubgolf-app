-- Character photos, uploaded by the admin. Stored in the database (small,
-- resized JPEGs) and served through the app at /api/players/:id/photo.
-- Clients only see players.photo_version (cache-busting counter).

alter table public.players add column photo_version int not null default 0;

create table public.player_photos (
  player_id  uuid primary key references public.players (id) on delete cascade,
  event_id   uuid not null references public.events (id) on delete cascade,
  mime       text not null check (mime in ('image/jpeg', 'image/png', 'image/webp')),
  data       text not null check (char_length(data) <= 400000), -- base64
  updated_at timestamptz not null default now()
);

alter table public.player_photos enable row level security;
revoke all on public.player_photos from anon, authenticated;
grant select, insert, update, delete on public.player_photos to service_role;
