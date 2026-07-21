-- Cordon trip site: places table + row-level security policies.
-- Run this once in the Supabase SQL editor (Dashboard -> SQL Editor -> New query -> Run).

create table if not exists places (
  id text primary key,
  source text not null check (source in ('trail','attraction','viewpoint','shopping')),
  name text not null,
  description text,
  category text,
  website text,
  place_id text,
  lat double precision,
  lng double precision,
  drive_min integer,
  meta jsonb not null default '{}'::jsonb,
  seed_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists places_source_idx on places (source, seed_order);

alter table places enable row level security;

-- Anyone (anon key) can read — this is what the public site uses.
create policy "public read" on places
  for select
  using (true);

-- Only a logged-in (authenticated) session can write — this is what admin.html uses
-- after you sign in with the user you create in Authentication -> Users.
create policy "authenticated insert" on places
  for insert
  to authenticated
  with check (true);

create policy "authenticated update" on places
  for update
  to authenticated
  using (true)
  with check (true);

create policy "authenticated delete" on places
  for delete
  to authenticated
  using (true);
