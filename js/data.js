// Normalizes data into one common shape:
// { id, source, name, desc, category, lat, lng, geocoded, website, place_id, drive_min, meta }
// Original fields are preserved (never lossily flattened) under `meta`.
//
// The LIVE app (loadAllItems below) reads from Supabase — that's the single
// source of truth once migrated. The JSON-based normalizers/loadItemsBySource
// stay here only to support re-seeding the DB from data/*.json if ever needed
// (see migrate-to-supabase.html / migrate-to-supabase.ps1).

import { supabase, supabaseReady } from './supabase-client.js';

export const SOURCE_ORDER = ['trail', 'attraction', 'viewpoint', 'shopping'];

export function rowToItem(row, number) {
  return {
    id: row.id,
    source: row.source,
    name: row.name,
    desc: row.description || '',
    category: row.category,
    lat: row.lat ?? null,
    lng: row.lng ?? null,
    geocoded: row.lat != null && row.lng != null,
    website: row.website || '',
    place_id: row.place_id || null,
    drive_min: row.drive_min ?? null,
    meta: row.meta || {},
    seed_order: row.seed_order,
    number,
  };
}

export async function loadAllItems() {
  if (!supabaseReady) {
    throw new Error('Supabase אינו מוגדר (js/supabase-client.js) — לא ניתן לטעון נתונים.');
  }
  const { data, error } = await supabase.from('places').select('*');
  if (error) throw new Error(`נכשל בטעינת מקומות: ${error.message}`);

  const sorted = [...data].sort((a, b) => {
    const ra = SOURCE_ORDER.indexOf(a.source);
    const rb = SOURCE_ORDER.indexOf(b.source);
    if (ra !== rb) return ra - rb;
    return (a.seed_order ?? 0) - (b.seed_order ?? 0);
  });

  // Continuous numbering across the merged list (matches the "Excel row number"
  // idea from the old per-dataset maps, but as one sequence across all 4 sources).
  return sorted.map((row, i) => rowToItem(row, i + 1));
}

// ---- JSON-based re-seed helpers (not used by the live app) ----

const SOURCES = [
  { key: 'trail', file: 'data/trails.json', label: 'מסלולי הליכה' },
  { key: 'attraction', file: 'data/attractions.json', label: 'אטרקציות' },
  { key: 'viewpoint', file: 'data/viewpoints.json', label: 'נקודות תצפית' },
  { key: 'shopping', file: 'data/shopping.json', label: 'קניות' },
];

function normalizeTrail(raw, i) {
  return {
    id: `trail-${i}`,
    source: 'trail',
    name: raw.name,
    desc: raw.desc_he || '',
    category: raw.category,
    lat: raw.lat ?? null,
    lng: raw.lng ?? null,
    geocoded: raw.lat != null && raw.lng != null,
    website: raw.website || '',
    place_id: raw.place_id || null,
    drive_min: raw.drive_min ?? null,
    meta: {
      difficulty: raw.difficulty,
      walk_hours: raw.walk_hours,
      rating: raw.rating,
      rating_count: raw.rating_count,
      extra_cost: raw.extra_cost || '',
    },
  };
}

function normalizeAttraction(raw, i) {
  return {
    id: `attraction-${i}`,
    source: 'attraction',
    name: raw.name,
    desc: raw.desc || '',
    category: raw.category,
    lat: raw.lat ?? null,
    lng: raw.lng ?? null,
    geocoded: raw.lat != null && raw.lng != null,
    website: raw.website || '',
    place_id: raw.place_id || null,
    drive_min: raw.drive_min ?? null,
    meta: {
      type: raw.type || '',
      cost: raw.cost || '',
    },
  };
}

function normalizeViewpoint(raw, i) {
  return {
    id: `viewpoint-${i}`,
    source: 'viewpoint',
    name: raw.name,
    desc: raw.desc || '',
    category: raw.category,
    lat: raw.lat ?? null,
    lng: raw.lng ?? null,
    geocoded: raw.lat != null && raw.lng != null,
    website: raw.website || '',
    place_id: raw.place_id || null,
    drive_min: raw.drive_min ?? null,
    meta: {
      walk_min: raw.walk_min ?? null,
      cost: raw.cost || '',
    },
  };
}

function normalizeShopping(raw, i) {
  return {
    id: `shopping-${i}`,
    source: 'shopping',
    name: raw.name,
    desc: raw.desc || '',
    category: raw.category,
    lat: raw.lat ?? null,
    lng: raw.lng ?? null,
    geocoded: raw.lat != null && raw.lng != null,
    website: raw.website || '',
    place_id: raw.place_id || null,
    drive_min: raw.drive_min ?? null,
    meta: {
      type: raw.type || '',
      hours: raw.hours || [],
    },
  };
}

const NORMALIZERS = {
  trail: normalizeTrail,
  attraction: normalizeAttraction,
  viewpoint: normalizeViewpoint,
  shopping: normalizeShopping,
};

// Returns { trail: [...], attraction: [...], viewpoint: [...], shopping: [...] },
// each array normalized but NOT flattened/numbered — used both by loadAllItems()
// below and by the one-time Supabase migration script (scripts/migrate-to-supabase.html).
export async function loadItemsBySource() {
  const entries = await Promise.all(
    SOURCES.map(async (s) => {
      const res = await fetch(s.file);
      if (!res.ok) throw new Error(`נכשל בטעינת ${s.file}: ${res.status}`);
      const raw = await res.json();
      return [s.key, raw.map((r, i) => NORMALIZERS[s.key](r, i))];
    })
  );
  return Object.fromEntries(entries);
}

export { SOURCES };
