-- Cordon trip site: shared "admin picks" favorites + itinerary.
-- Single-row table holding the one shared list everyone sees; only a
-- logged-in (authenticated) session — i.e. you, via admin.html — can edit it.
-- Run this once in the Supabase SQL editor (Dashboard -> SQL Editor -> New query -> Run).

create table if not exists shared_state (
  id text primary key default 'main',
  favorites jsonb not null default '[]'::jsonb,
  itinerary jsonb not null default '{"days":[]}'::jsonb,
  updated_at timestamptz not null default now()
);

insert into shared_state (id) values ('main')
  on conflict (id) do nothing;

alter table shared_state enable row level security;

-- Anyone (anon key) can read — this is what the public site uses to show
-- the shared favorites/itinerary to every visitor.
create policy "public read shared_state" on shared_state
  for select
  using (true);

-- Only a logged-in (authenticated) session can write — same rule as places,
-- enforced through admin.html after you sign in.
create policy "authenticated update shared_state" on shared_state
  for update
  to authenticated
  using (true)
  with check (true);
