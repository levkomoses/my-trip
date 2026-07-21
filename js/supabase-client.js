// Fill these in once you've created your Supabase project:
// Dashboard -> Settings -> API -> "Project URL" and "anon public" key.
// Both are safe to embed client-side — the SQL schema's row-level-security
// policies (supabase-schema.sql) are what actually enforce read/write rules.
const SUPABASE_URL = 'https://cmmmlfalznytjbyzyldu.supabase.co';
const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNtbW1sZmFsem55dGpieXp5bGR1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODQ1NzUyNTUsImV4cCI6MjEwMDE1MTI1NX0.Bldz-s1HwmS7pKZ1Jj-SQLydjbE71-kKr2mz5Dzm874';

export const supabaseReady = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

export const supabase = supabaseReady
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;
