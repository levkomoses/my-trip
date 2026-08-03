import { supabase, supabaseReady } from './supabase-client.js';
import { CATEGORIES, categoryMeta, SOURCE_META } from './categories.js';
import { haversineKm } from './utils.js';
import { rowToItem, SOURCE_ORDER } from './data.js';
import { loadSharedState, saveSharedState } from './shared-picks.js';

// Matches the taxonomies documented for each dataset — see README in the original handoff.
const SOURCE_CATEGORIES = {
  trail: ['lake', 'waterfall', 'summit', 'refuge', 'village', 'pasture', 'trail'],
  attraction: ['home', 'luge', 'waterpark', 'pool', 'lake', 'ropes', 'karting', 'animals', 'culture', 'nature', 'cablecar', 'spa', 'paragliding', 'watersport', 'scooter', 'amusement', 'other'],
  viewpoint: ['viewpoint', 'cablecar', 'village', 'canyon', 'lake', 'culture', 'waterfall', 'nature', 'other'],
  shopping: ['supermarket', 'bakery', 'mall'],
};

const META_FIELDS = {
  trail: [
    { key: 'difficulty', label: 'רמת קושי', type: 'select', options: [['Easy', 'קלה'], ['Moderate', 'בינונית'], ['Hard', 'קשה']] },
    { key: 'walk_hours', label: 'שעות הליכה', type: 'number', step: '0.5' },
    { key: 'rating', label: 'דירוג (אופציונלי)', type: 'number', step: '0.1' },
    { key: 'rating_count', label: 'מספר מדרגים (אופציונלי)', type: 'number' },
    { key: 'extra_cost', label: 'עלות נוספת (אם יש)', type: 'text' },
  ],
  attraction: [
    { key: 'type', label: 'סוג', type: 'text' },
    { key: 'cost', label: 'עלות', type: 'text' },
  ],
  viewpoint: [
    { key: 'walk_min', label: 'דקות הליכה מהחניה', type: 'number' },
    { key: 'cost', label: 'עלות', type: 'text' },
  ],
  shopping: [
    { key: 'type', label: 'סוג (טקסט חופשי)', type: 'text' },
    { key: 'hours', label: 'שעות פתיחה (שורה לכל יום)', type: 'textarea' },
  ],
};

const PIN_STORAGE_KEY = 'cordon_admin_pin';
const PIN_SESSION_KEY = 'cordon_admin_pin_unlocked';
const DEFAULT_PIN = '4718';

const getStoredPin = () => localStorage.getItem(PIN_STORAGE_KEY) || DEFAULT_PIN;
const isPinUnlocked = () => sessionStorage.getItem(PIN_SESSION_KEY) === '1';

// "Keep both, not actually a duplicate" — dismissed pairs persist locally so
// the scan doesn't keep re-flagging the same confirmed-fine pair every time.
const DISMISSED_DUPES_KEY = 'cordon_admin_dismissed_dupes';
const pairKey = (id1, id2) => [id1, id2].sort().join('|');
function getDismissedPairs() {
  try {
    return new Set(JSON.parse(localStorage.getItem(DISMISSED_DUPES_KEY) || '[]'));
  } catch {
    return new Set();
  }
}
function dismissPair(id1, id2) {
  const set = getDismissedPairs();
  set.add(pairKey(id1, id2));
  localStorage.setItem(DISMISSED_DUPES_KEY, JSON.stringify([...set]));
}

let items = []; // all loaded rows, normalized + numbered
let sharedState = { favorites: [], itinerary: { days: [] } }; // admin-curated picks, kept in sync with shared_state table
let activeAdminSource = 'trail';
let editingId = null;
let formMap = null;
let formMarker = null;
let formPickArmed = false;
let currentUser = null;

const el = (id) => document.getElementById(id);

async function loadItems() {
  const { data, error } = await supabase.from('places').select('*');
  if (error) throw error;
  const sorted = [...data].sort((a, b) => {
    const ra = SOURCE_ORDER.indexOf(a.source);
    const rb = SOURCE_ORDER.indexOf(b.source);
    if (ra !== rb) return ra - rb;
    return (a.seed_order ?? 0) - (b.seed_order ?? 0);
  });
  items = sorted.map((row, i) => rowToItem(row, i + 1));
}

const COMBINING_DIACRITICS = new RegExp('[\u0300-\u036f]', 'g');

function normalizeName(s) {
  return (s || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(COMBINING_DIACRITICS, '')
    .replace(/[^\w\s]/g, '')
    .trim();
}

function tokenOverlapRatio(a, b) {
  const ta = new Set(normalizeName(a).split(/\s+/).filter(Boolean));
  const tb = new Set(normalizeName(b).split(/\s+/).filter(Boolean));
  if (ta.size === 0 || tb.size === 0) return 0;
  let common = 0;
  ta.forEach((t) => { if (tb.has(t)) common++; });
  return common / Math.min(ta.size, tb.size);
}

function findDuplicates(candidate, excludeId) {
  return items.filter((it) => {
    if (it.source !== candidate.source) return false;
    if (excludeId && it.id === excludeId) return false;
    const nameHit = tokenOverlapRatio(it.name, candidate.name) > 0.6;
    const geoHit =
      it.geocoded && candidate.lat != null && candidate.lng != null &&
      haversineKm(it.lat, it.lng, candidate.lat, candidate.lng) < 0.15;
    return nameHit || geoHit;
  });
}

// Full pairwise scan across the whole existing dataset — unlike findDuplicates()
// above (which only checks a new candidate against what already exists), this
// catches duplicates that were already sitting in the data (e.g. from the
// original import) or that slipped through the add-time check for any reason.
function scanAllDuplicates() {
  const dismissed = getDismissedPairs();
  const seen = new Set();
  const groups = [];
  for (let i = 0; i < items.length; i++) {
    const a = items[i];
    if (seen.has(a.id)) continue;
    const group = [a];
    for (let j = i + 1; j < items.length; j++) {
      const b = items[j];
      if (b.source !== a.source || seen.has(b.id)) continue;
      if (dismissed.has(pairKey(a.id, b.id))) continue;
      const nameHit = tokenOverlapRatio(a.name, b.name) > 0.6;
      const geoHit = a.geocoded && b.geocoded && haversineKm(a.lat, a.lng, b.lat, b.lng) < 0.15;
      if (nameHit || geoHit) {
        group.push(b);
        seen.add(b.id);
      }
    }
    if (group.length > 1) {
      seen.add(a.id);
      groups.push(group);
    }
  }
  return groups;
}

function matchReasonText(a, b) {
  const parts = [];
  const nameSim = tokenOverlapRatio(a.name, b.name);
  if (nameSim > 0.6) parts.push(`שם דומה (${Math.round(nameSim * 100)}%)`);
  if (a.geocoded && b.geocoded) {
    const distM = Math.round(haversineKm(a.lat, a.lng, b.lat, b.lng) * 1000);
    if (distM < 150) parts.push(distM === 0 ? 'אותן קואורדינטות בדיוק' : `במרחק ${distM} מ' זה מזה`);
  }
  return parts.join(' + ') || 'התאמה';
}

function itemRowHtml(it, extraLine) {
  return `
    <div class="dupe-item" data-id="${it.id}">
      <div class="dupe-item-info">
        <b>#${it.number} ${it.name}</b>
        <span>${SOURCE_META[it.source].label} · ${categoryMeta(it.category).label} · ${it.geocoded ? `${it.lat.toFixed(5)}, ${it.lng.toFixed(5)}` : 'ללא מיקום'}</span>
        ${extraLine ? `<span class="dupe-match-reason">↔ ${extraLine}</span>` : ''}
      </div>
      <button class="btn btn-sm btn-danger-outline" data-del="${it.id}" type="button">מחיקה</button>
    </div>`;
}

function renderDupesResults() {
  const groups = scanAllDuplicates();
  const wrap = el('admin-dupes-results');
  if (groups.length === 0) {
    wrap.innerHTML = '<p class="empty-state">לא נמצאו כפילויות חשודות.</p>';
    return;
  }
  wrap.innerHTML = groups
    .map((group, gi) => {
      const [anchor, ...rest] = group;
      const anchorRow = itemRowHtml(anchor, rest.length === 1 ? `זהה ל-#${rest[0].number} — ${matchReasonText(anchor, rest[0])}` : `דומה ל-${rest.length} רשומות נוספות למטה`);
      const restRows = rest.map((it) => itemRowHtml(it, `זהה ל-#${anchor.number} ${anchor.name} — ${matchReasonText(anchor, it)}`)).join('');
      return `
        <div class="dupe-group" data-group="${gi}">
          <div class="dupe-group-header">
            <div class="dupe-group-reason">קבוצה ${gi + 1} — ${group.length} רשומות תואמות</div>
            <button type="button" class="btn btn-sm btn-outline" data-keep-group="${gi}">השאר את כולם — זו לא כפילות</button>
          </div>
          ${anchorRow}${restRows}
        </div>`;
    })
    .join('');

  wrap.querySelectorAll('[data-keep-group]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const group = groups[Number(btn.dataset.keepGroup)];
      const [anchor, ...rest] = group;
      rest.forEach((it) => dismissPair(anchor.id, it.id));
      renderDupesResults();
    });
  });

  wrap.querySelectorAll('[data-del]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.del;
      const item = items.find((it) => it.id === id);
      if (!confirm(`למחוק את "${item.name}"? הפעולה בלתי הפיכה.`)) return;
      const { data, error } = await supabase.from('places').delete().eq('id', id).select();
      if (error) {
        alert('מחיקה נכשלה: ' + error.message);
        return;
      }
      if (!data || data.length === 0) {
        alert('המחיקה לא בוצעה — כנראה שההתחברות שלך לא תקפה. נסו להתנתק ולהתחבר מחדש.');
        return;
      }
      await loadItems();
      renderSourceTabs();
      renderTable();
      renderDupesResults();
    });
  });
}

// ---------- pin gate (quick-access convenience layer, not real security) ----------

function initPinGate() {
  const gate = el('admin-pin-gate');

  const unlock = () => {
    sessionStorage.setItem(PIN_SESSION_KEY, '1');
    gate.hidden = true;
    initAuth();
  };

  if (isPinUnlocked()) {
    unlock();
  } else {
    el('admin-pin-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const input = el('admin-pin-input');
      const errEl = el('admin-pin-error');
      if (input.value.trim() === getStoredPin()) {
        errEl.hidden = true;
        input.value = '';
        unlock();
      } else {
        errEl.hidden = false;
      }
    });
  }

  el('admin-change-pin-btn').addEventListener('click', () => {
    const current = prompt('הקלידו את קוד הגישה הנוכחי:');
    if (current === null) return;
    if (current.trim() !== getStoredPin()) {
      alert('קוד נוכחי שגוי.');
      return;
    }
    const next = prompt('קוד גישה חדש (4 ספרות):');
    if (next === null) return;
    if (!/^\d{4}$/.test(next.trim())) {
      alert('הקוד חייב להיות בדיוק 4 ספרות.');
      return;
    }
    localStorage.setItem(PIN_STORAGE_KEY, next.trim());
    alert('קוד הגישה עודכן בהצלחה.');
  });
}

// ---------- auth ----------

function showPanel(name) {
  ['admin-not-configured', 'admin-login-panel', 'admin-main', 'admin-dupes-panel'].forEach((id) => {
    el(id).hidden = id !== name;
  });
}

async function initAuth() {
  if (!supabaseReady) {
    showPanel('admin-not-configured');
    return;
  }

  const { data: { session } } = await supabase.auth.getSession();
  await handleSession(session);

  supabase.auth.onAuthStateChange((_event, session) => handleSession(session));

  el('admin-login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = el('admin-email').value.trim();
    const password = el('admin-password').value;
    const errEl = el('admin-login-error');
    errEl.hidden = true;
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      errEl.textContent = 'התחברות נכשלה: ' + error.message;
      errEl.hidden = false;
    }
  });

  el('admin-logout-btn').addEventListener('click', () => supabase.auth.signOut());
}

async function handleSession(session) {
  currentUser = session?.user ?? null;
  if (!currentUser) {
    showPanel('admin-login-panel');
    el('admin-user-info').hidden = true;
    return;
  }
  el('admin-user-info').hidden = false;
  el('admin-user-email').textContent = currentUser.email;
  showPanel('admin-main');
  await loadItems();
  sharedState = await loadSharedState();
  renderSourceTabs();
  renderTable();
}

// ---------- table ----------

function renderSourceTabs() {
  const wrap = el('admin-source-tabs');
  wrap.innerHTML = SOURCE_ORDER.map((key) => {
    const count = items.filter((it) => it.source === key).length;
    return `<button type="button" data-source="${key}" class="${key === activeAdminSource ? 'is-active' : ''}">${SOURCE_META[key].label} (${count})</button>`;
  }).join('');
  wrap.querySelectorAll('button').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeAdminSource = btn.dataset.source;
      renderSourceTabs();
      renderTable();
    });
  });
}

function renderTable() {
  const body = el('admin-table-body');
  const rows = items.filter((it) => it.source === activeAdminSource);
  el('admin-empty-state').hidden = rows.length > 0;
  body.innerHTML = rows
    .map((it) => {
      const meta = categoryMeta(it.category);
      const loc = it.geocoded ? '✓' : '<span class="admin-unverified-dot">⚠ לא מאומת</span>';
      return `
        <tr data-id="${it.id}">
          <td>${it.number}</td>
          <td class="wrap">${it.name}</td>
          <td>${meta.label}</td>
          <td>${loc}</td>
          <td>${it.drive_min ?? '—'}</td>
          <td>
            <div class="admin-row-actions">
              <button data-act="edit">עריכה</button>
              <button data-act="delete">מחיקה</button>
            </div>
          </td>
        </tr>`;
    })
    .join('');
  body.querySelectorAll('button[data-act="edit"]').forEach((btn) => {
    btn.addEventListener('click', () => openForm(btn.closest('tr').dataset.id));
  });
  body.querySelectorAll('button[data-act="delete"]').forEach((btn) => {
    btn.addEventListener('click', () => deleteItem(btn.closest('tr').dataset.id));
  });
}

async function deleteItem(id) {
  const item = items.find((it) => it.id === id);
  if (!confirm(`למחוק את "${item.name}"? הפעולה בלתי הפיכה.`)) return;
  const { data, error } = await supabase.from('places').delete().eq('id', id).select();
  if (error) {
    alert('מחיקה נכשלה: ' + error.message);
    return;
  }
  if (!data || data.length === 0) {
    alert('המחיקה לא בוצעה — כנראה שההתחברות שלך לא תקפה. נסו להתנתק ולהתחבר מחדש.');
    return;
  }
  await loadItems();
  renderSourceTabs();
  renderTable();
}

// ---------- add/edit form ----------

function populateCategorySelect(source, selected) {
  const sel = el('f-category');
  sel.innerHTML = SOURCE_CATEGORIES[source]
    .map((key) => `<option value="${key}" ${key === selected ? 'selected' : ''}>${categoryMeta(key).label}</option>`)
    .join('');
}

function populateMetaFields(source, meta = {}) {
  const wrap = el('f-meta-fields');
  wrap.innerHTML = META_FIELDS[source]
    .map((f) => {
      const value = meta[f.key] ?? '';
      const id = `f-meta-${f.key}`;
      if (f.type === 'select') {
        return `<label>${f.label}<select id="${id}">${f.options
          .map(([v, l]) => `<option value="${v}" ${v === value ? 'selected' : ''}>${l}</option>`)
          .join('')}</select></label>`;
      }
      if (f.type === 'textarea') {
        const text = Array.isArray(value) ? value.join('\n') : value;
        return `<label>${f.label}<textarea id="${id}" rows="3">${text}</textarea></label>`;
      }
      return `<label>${f.label}<input id="${id}" type="${f.type}" ${f.step ? `step="${f.step}"` : ''} value="${value}" /></label>`;
    })
    .join('');
}

function readMetaFields(source) {
  const meta = {};
  META_FIELDS[source].forEach((f) => {
    const node = el(`f-meta-${f.key}`);
    if (!node) return;
    if (f.type === 'number') {
      meta[f.key] = node.value === '' ? null : Number(node.value);
    } else if (f.type === 'textarea' && f.key === 'hours') {
      meta[f.key] = node.value.split('\n').map((s) => s.trim()).filter(Boolean);
    } else {
      meta[f.key] = node.value;
    }
  });
  return meta;
}

function initFormMap() {
  if (formMap) return;
  formMap = L.map('f-map', { zoomControl: false }).setView([45.918, 6.6075], 10);
  L.control.zoom({ position: 'bottomleft' }).addTo(formMap);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18 }).addTo(formMap);
  formMap.on('click', (e) => {
    if (!formPickArmed) return;
    formPickArmed = false;
    formMap.getContainer().classList.remove('destination-pick-armed');
    setFormMarker(e.latlng.lat, e.latlng.lng);
    el('f-lat').value = e.latlng.lat.toFixed(6);
    el('f-lng').value = e.latlng.lng.toFixed(6);
  });
}

function setFormMarker(lat, lng) {
  if (formMarker) formMap.removeLayer(formMarker);
  formMarker = L.marker([lat, lng]).addTo(formMap);
  formMap.setView([lat, lng], 13);
}

async function geocodeAddress(address) {
  const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(address)}&format=json&limit=1`;
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error('שירות האיתור לא זמין כרגע');
  const results = await res.json();
  if (!results.length) throw new Error('לא נמצא מיקום תואם לכתובת הזו');
  return { lat: Number(results[0].lat), lng: Number(results[0].lon) };
}

function openForm(id) {
  editingId = id || null;
  const item = id ? items.find((it) => it.id === id) : null;

  el('admin-form-title').textContent = item ? `עריכת מקום #${item.number}` : 'הוספת מקום';
  el('admin-delete-btn').hidden = !item;
  el('admin-duplicate-warning').hidden = true;
  el('admin-form-error').hidden = true;
  el('f-address').value = '';
  el('f-geocode-error').hidden = true;

  const source = item?.source || activeAdminSource;
  el('f-source').value = source;
  el('f-name').value = item?.name || '';
  el('f-desc').value = item?.desc || '';
  el('f-drive-min').value = item?.drive_min ?? '';
  el('f-website').value = item?.website || '';
  el('f-lat').value = item?.lat ?? '';
  el('f-lng').value = item?.lng ?? '';
  el('f-favorite').checked = item ? sharedState.favorites.includes(item.id) : false;

  populateCategorySelect(source, item?.category);
  populateMetaFields(source, item?.meta);

  el('admin-form-backdrop').hidden = false;
  el('admin-form-panel').hidden = false;

  requestAnimationFrame(() => {
    initFormMap();
    formMap.invalidateSize();
    if (item?.geocoded) setFormMarker(item.lat, item.lng);
    else if (formMarker) {
      formMap.removeLayer(formMarker);
      formMarker = null;
    }
  });
}

function applyJsonToForm(parsed) {
  if (!parsed.source || !SOURCE_CATEGORIES[parsed.source]) {
    throw new Error('שדה "source" חסר או לא תקין (חייב להיות trail/attraction/viewpoint/shopping)');
  }
  if (!parsed.name) throw new Error('שדה "name" חסר');

  el('f-address').value = '';
  el('f-geocode-error').hidden = true;
  el('f-source').value = parsed.source;
  el('f-name').value = parsed.name || '';
  el('f-desc').value = parsed.desc || '';
  el('f-drive-min').value = parsed.drive_min ?? '';
  el('f-website').value = parsed.website || '';
  el('f-lat').value = parsed.lat ?? '';
  el('f-lng').value = parsed.lng ?? '';

  populateCategorySelect(parsed.source, parsed.category);
  populateMetaFields(parsed.source, parsed.meta || {});

  if (parsed.lat != null && parsed.lng != null) {
    initFormMap();
    formMap.invalidateSize();
    setFormMarker(parsed.lat, parsed.lng);
  }
}

function closeForm() {
  el('admin-form-backdrop').hidden = true;
  el('admin-form-panel').hidden = true;
  editingId = null;
}

function buildCandidateFromForm() {
  const source = el('f-source').value;
  return {
    source,
    name: el('f-name').value.trim(),
    desc: el('f-desc').value.trim(),
    category: el('f-category').value,
    drive_min: el('f-drive-min').value === '' ? null : Number(el('f-drive-min').value),
    website: el('f-website').value.trim(),
    lat: el('f-lat').value === '' ? null : Number(el('f-lat').value),
    lng: el('f-lng').value === '' ? null : Number(el('f-lng').value),
    meta: readMetaFields(source),
  };
}

async function applyFavoriteToggle(itemId, isFavorite) {
  const favorites = new Set(sharedState.favorites);
  if (isFavorite === favorites.has(itemId)) return;
  if (isFavorite) favorites.add(itemId);
  else favorites.delete(itemId);
  const next = { favorites: [...favorites], itinerary: sharedState.itinerary };
  await saveSharedState(next);
  sharedState = next;
}

async function saveCandidate(candidate, duplicateNote) {
  const meta = duplicateNote ? { ...candidate.meta, duplicate_note: duplicateNote } : candidate.meta;
  const isFavorite = el('f-favorite').checked;
  const itemId = editingId || `${candidate.source}-${Date.now()}`;
  if (editingId) {
    // .select() is required to detect a failure mode where RLS blocks the
    // write (e.g. session expired): Postgres just matches zero rows and
    // Supabase reports success with an empty array — no error is thrown
    // unless we explicitly check that a row actually came back.
    const { data, error } = await supabase
      .from('places')
      .update({
        source: candidate.source,
        name: candidate.name,
        description: candidate.desc,
        category: candidate.category,
        drive_min: candidate.drive_min,
        website: candidate.website,
        lat: candidate.lat,
        lng: candidate.lng,
        meta,
      })
      .eq('id', editingId)
      .select();
    if (error) throw error;
    if (!data || data.length === 0) {
      throw new Error('השמירה לא בוצעה — כנראה שההתחברות שלך לא תקפה. נסו להתנתק ולהתחבר מחדש.');
    }
  } else {
    const sameSource = items.filter((it) => it.source === candidate.source);
    const nextSeedOrder = sameSource.length ? Math.max(...sameSource.map((it) => it.seed_order ?? 0)) + 1 : 0;
    const { error } = await supabase.from('places').insert({
      id: itemId,
      source: candidate.source,
      name: candidate.name,
      description: candidate.desc,
      category: candidate.category,
      drive_min: candidate.drive_min,
      website: candidate.website,
      lat: candidate.lat,
      lng: candidate.lng,
      meta,
      seed_order: nextSeedOrder,
    });
    if (error) throw error;
  }
  await applyFavoriteToggle(itemId, isFavorite);
  await loadItems();
  renderSourceTabs();
  renderTable();
  closeForm();
}

function showDuplicateWarning(candidate, matches) {
  const box = el('admin-duplicate-warning');
  box.hidden = false;
  box.innerHTML = `
    <strong>יכול להיות שזה כבר קיים במערכת:</strong>
    <ul>${matches
      .map(
        (m) => `<li>#${m.number} — ${m.name} <button type="button" class="btn btn-sm btn-danger-outline" data-replace="${m.id}">מחיקת הקיים והחלפה בחדש</button></li>`
      )
      .join('')}</ul>
    <div class="admin-duplicate-actions">
      <button type="button" class="btn btn-sm btn-outline" id="dup-cancel-btn">זה אותו מקום — בטל</button>
      <button type="button" class="btn btn-sm btn-primary" id="dup-force-btn">מקום שונה בכל זאת — הוסף עם הערה</button>
    </div>
  `;
  el('dup-cancel-btn').addEventListener('click', () => { box.hidden = true; });
  el('dup-force-btn').addEventListener('click', async () => {
    const note = `נבדק מול: ${matches.map((m) => `#${m.number} ${m.name}`).join(', ')}`;
    try {
      await saveCandidate(candidate, note);
    } catch (err) {
      el('admin-form-error').hidden = false;
      el('admin-form-error').textContent = 'שמירה נכשלה: ' + err.message;
    }
  });
  box.querySelectorAll('[data-replace]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const oldId = btn.dataset.replace;
      const oldItem = items.find((it) => it.id === oldId);
      if (!confirm(`למחוק את "${oldItem?.name}" ולשמור את החדש במקומו? הפעולה בלתי הפיכה.`)) return;
      try {
        const { data: delData, error: delError } = await supabase.from('places').delete().eq('id', oldId).select();
        if (delError) throw delError;
        if (!delData || delData.length === 0) {
          throw new Error('המחיקה לא בוצעה — כנראה שההתחברות שלך לא תקפה. נסו להתנתק ולהתחבר מחדש.');
        }
        await saveCandidate(candidate, null);
      } catch (err) {
        el('admin-form-error').hidden = false;
        el('admin-form-error').textContent = 'הפעולה נכשלה: ' + err.message;
      }
    });
  });
}

function initForm() {
  el('admin-add-btn').addEventListener('click', () => openForm(null));
  el('admin-form-close-btn').addEventListener('click', closeForm);
  el('admin-form-backdrop').addEventListener('click', closeForm);

  el('admin-scan-dupes-btn').addEventListener('click', () => {
    renderDupesResults();
    showPanel('admin-dupes-panel');
  });
  el('dupes-close-btn').addEventListener('click', () => showPanel('admin-main'));

  el('json-import-toggle-btn').addEventListener('click', (e) => {
    const box = el('json-import-box');
    box.hidden = !box.hidden;
    e.currentTarget.textContent = box.hidden ? 'יש לי JSON מוכן (מקלוד) — ייבוא מהיר' : 'הסתרת ייבוא JSON';
  });
  el('json-import-apply-btn').addEventListener('click', () => {
    const errEl = el('json-import-error');
    errEl.hidden = true;
    try {
      const parsed = JSON.parse(el('json-import-input').value);
      applyJsonToForm(parsed);
      el('json-import-box').hidden = true;
      el('json-import-input').value = '';
    } catch (err) {
      errEl.hidden = false;
      errEl.textContent = 'לא ניתן לקרוא את ה-JSON: ' + err.message;
    }
  });

  el('f-source').addEventListener('change', (e) => {
    populateCategorySelect(e.target.value, null);
    populateMetaFields(e.target.value, {});
  });

  el('f-pick-map-btn').addEventListener('click', () => {
    formPickArmed = true;
    formMap.getContainer().classList.add('destination-pick-armed');
  });

  el('f-geocode-btn').addEventListener('click', async () => {
    const address = el('f-address').value.trim();
    const errEl = el('f-geocode-error');
    errEl.hidden = true;
    if (!address) return;
    const btn = el('f-geocode-btn');
    btn.disabled = true;
    btn.textContent = 'מאתר...';
    try {
      const { lat, lng } = await geocodeAddress(address);
      el('f-lat').value = lat;
      el('f-lng').value = lng;
      initFormMap();
      formMap.invalidateSize();
      setFormMarker(lat, lng);
    } catch (err) {
      errEl.hidden = false;
      errEl.textContent = err.message;
    } finally {
      btn.disabled = false;
      btn.textContent = 'איתור מיקום';
    }
  });

  el('admin-delete-btn').addEventListener('click', () => {
    if (editingId) {
      closeForm();
      deleteItem(editingId);
    }
  });

  el('admin-item-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const candidate = buildCandidateFromForm();
    if (!candidate.name) return;

    // Only check for duplicates when adding a NEW place — an existing item
    // being edited may legitimately sit right next to a similarly-named one
    // (e.g. "Sentier du Plateau de Beauregard" vs "Boucle du Plateau de
    // Beauregard"), and re-flagging that as a duplicate on every edit just
    // silently blocked saving instead of showing a clear error.
    if (!editingId) {
      const matches = findDuplicates(candidate, editingId);
      if (matches.length > 0) {
        showDuplicateWarning(candidate, matches);
        return;
      }
    }
    try {
      await saveCandidate(candidate, null);
    } catch (err) {
      el('admin-form-error').hidden = false;
      el('admin-form-error').textContent = 'שמירה נכשלה: ' + err.message;
    }
  });
}

initForm();
initPinGate();
