-- Map support: optional coordinates per bar (from the OpenStreetMap search).

alter table public.bars
  add column lat double precision check (lat between -90 and 90),
  add column lng double precision check (lng between -180 and 180),
  add constraint bars_lat_lng_together check ((lat is null) = (lng is null));
