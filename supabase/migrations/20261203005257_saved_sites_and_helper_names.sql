-- Saved job sites and helper names (the panel, 3 Dec 2026): the Coordinator picks "Pacita Main Office – <address>"
-- from a list instead of typing coordinates again. Helpers don't use the app any more (no time-in): they're typed
-- names on the job, kept in its history. Unused for 30 days = removed (nightly), so the list doesn't rot.
alter table public.jobs add column helper_names text[] not null default '{}';

create table public.saved_entries (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('site', 'helper')),
  key text not null, -- lower-case client + address (site) or name (helper): one row each
  name text not null check (length(trim(name)) > 0), -- site: the client / place name; helper: their name
  address text,
  site_lat double precision,
  site_lon double precision,
  last_used_at timestamptz not null default now(),
  created_by uuid references public.profiles(id) on delete set null,
  unique (kind, key),
  check (kind = 'helper' or (address is not null and site_lat is not null and site_lon is not null))
);
alter table public.saved_entries enable row level security;
create policy "office staff use saved entries" on public.saved_entries for all to authenticated
  using (public.is_office_staff()) with check (public.is_office_staff());

select cron.schedule('saved-entries-expire', '30 3 * * *',
  $$delete from public.saved_entries where last_used_at < now() - interval '30 days'$$);
