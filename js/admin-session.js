// Detects whether this browser is currently logged in via admin.html's
// Supabase Auth session (the same session, since it's the same Supabase
// project/localStorage). When it is, the regular star/day-planner UI on the
// main site edits the shared favorites/itinerary instead of this device's
// personal ones — see store.isAdmin in state.js.
import { supabase, supabaseReady } from './supabase-client.js';
import { store } from './state.js';

export async function initAdminSession() {
  if (!supabaseReady) return;
  const { data: { session } } = await supabase.auth.getSession();
  store.setIsAdmin(!!session?.user);
  supabase.auth.onAuthStateChange((_event, session) => {
    store.setIsAdmin(!!session?.user);
  });
}
