-- Explicit table grants for the API roles.
-- Newer Supabase projects no longer grant table access to anon/authenticated/
-- service_role automatically, so without this the server gets
-- "permission denied" (42501) and clients can't read anything.
-- Model stays the same: clients may only SELECT (and RLS still applies),
-- the server-side service role may read and write.

grant usage on schema public to anon, authenticated, service_role;

grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

grant select on all tables in schema public to anon, authenticated;
-- Token hashes stay invisible to clients.
revoke all on public.event_secrets from anon, authenticated;

-- Same for tables added by future migrations.
alter default privileges in schema public grant select, insert, update, delete on tables to service_role;
alter default privileges in schema public grant usage, select on sequences to service_role;
