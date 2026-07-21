-- TEMPORARY policy so the one-time migration can insert using the anon key
-- (avoids the service_role "secret key" restriction entirely). Run this,
-- tell Claude, and after the migration succeeds run migrate-temp-policy-drop.sql
-- to remove it again — the real admin.html write access still requires login
-- either way, since that goes through Supabase Auth, not this policy.

create policy "temp anon insert for migration" on places
  for insert
  to anon
  with check (true);
