import { supabase, supabaseReady } from './supabase-client.js';
import { CATEGORIES, categoryMeta, SOURCE_META } from './categories.js';
import { haversineKm } from './utils.js';
import { rowToItem, SOURCE_ORDER } from './data.js';

// Matches the taxonomies documented for each dataset — see README in the original handoff.
const SOURCE_CATEGORIES = {
  trail: ['lake', 'waterfall', 'summit', 'refuge', 'village', 'pasture', 'trail'],
  attraction: ['luge', 'waterpark', 'pool', 'lake', 'ropes', 'karting', 'animals', 'culture', 'nature', 'cablecar', 'spa', 'paragliding', 'watersport', 'scooter', 'amusement', 'other'],
  viewpoint: ['viewpoint', 'cablecar', 'village', 'canyon', 'lake', 'culture', 'waterfall', 'nature', 'other'],
  shopping: ['supermarket', 'bakery', 'mall'],
};

const META_FIELDS = {
  trail: [
    { key: 'difficulty', label: 'רמת קושי', type: 'select', options: [['Easy', 'קלה'], ['Moderate', 'בינונית']] },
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

let items = []; // all loaded rows, normalized + numbered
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
  ['admin-not-configured', 'admin-login-panel', 'admin-main'].forEach((id) => {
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
  const { error } = await supabase.from('places').delete().eq('id', id);
  if (error) {
    alert('מחיקה נכשלה: ' + error.message);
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

function openForm(id) {
  editingId = id || null;
  const item = id ? items.find((it) => it.id === id) : null;

  el('admin-form-title').textContent = item ? 'עריכת מקום' : 'הוספת מקום';
  el('admin-delete-btn').hidden = !item;
  el('admin-duplicate-warning').hidden = true;
  el('admin-form-error').hidden = true;

  const source = item?.source || activeAdminSource;
  el('f-source').value = source;
  el('f-name').value = item?.name || '';
  el('f-desc').value = item?.desc || '';
  el('f-drive-min').value = item?.drive_min ?? '';
  el('f-website').value = item?.website || '';
  el('f-lat').value = item?.lat ?? '';
  el('f-lng').value = item?.lng ?? '';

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

async function saveCandidate(candidate, duplicateNote) {
  const meta = duplicateNote ? { ...candidate.meta, duplicate_note: duplicateNote } : candidate.meta;
  if (editingId) {
    const { error } = await supabase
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
      .eq('id', editingId);
    if (error) throw error;
  } else {
    const sameSource = items.filter((it) => it.source === candidate.source);
    const nextSeedOrder = sameSource.length ? Math.max(...sameSource.map((it) => it.seed_order ?? 0)) + 1 : 0;
    const { error } = await supabase.from('places').insert({
      id: `${candidate.source}-${Date.now()}`,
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
    <ul>${matches.map((m) => `<li>#${m.number} — ${m.name}</li>`).join('')}</ul>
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
}

function initForm() {
  el('admin-add-btn').addEventListener('click', () => openForm(null));
  el('admin-form-close-btn').addEventListener('click', closeForm);
  el('admin-form-backdrop').addEventListener('click', closeForm);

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

    const matches = findDuplicates(candidate, editingId);
    if (matches.length > 0) {
      showDuplicateWarning(candidate, matches);
      return;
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
