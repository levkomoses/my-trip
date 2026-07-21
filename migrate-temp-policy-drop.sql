-- Run this after the migration succeeds, to remove the temporary policy
-- from migrate-temp-policy.sql and restore authenticated-only writes.

drop policy "temp anon insert for migration" on places;
