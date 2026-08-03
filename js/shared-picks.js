// Reads/writes the single shared "admin picks" row (favorites + itinerary)
// that every visitor sees. Public read (index.html); write is admin-only,
// enforced by the shared_state table's RLS policy (see
// supabase-shared-state-schema.sql) — admin.js is the only caller of save().
import { supabase, supabaseReady } from './supabase-client.js';

const ROW_ID = 'main';
const EMPTY = { favorites: [], itinerary: { days: [] } };

export async function loadSharedState() {
  if (!supabaseReady) return EMPTY;
  const { data, error } = await supabase
    .from('shared_state')
    .select('favorites,itinerary')
    .eq('id', ROW_ID)
    .maybeSingle();
  if (error || !data) return EMPTY;
  return {
    favorites: data.favorites || [],
    itinerary: data.itinerary && data.itinerary.days ? data.itinerary : { days: [] },
  };
}

export async function saveSharedState({ favorites, itinerary }) {
  // .select() after .update() is required to detect this failure mode: if RLS
  // blocks the write (e.g. session isn't really authenticated), Postgres just
  // matches zero rows and Supabase reports success with an empty array — no
  // error is thrown unless we explicitly check that a row actually came back.
  const { data, error } = await supabase
    .from('shared_state')
    .update({ favorites, itinerary, updated_at: new Date().toISOString() })
    .eq('id', ROW_ID)
    .select();
  if (error) throw error;
  if (!data || data.length === 0) {
    throw new Error('השמירה לא בוצעה — כנראה שההתחברות שלך לא תקפה. נסו להתנתק ולהתחבר מחדש בדף הניהול.');
  }
}
