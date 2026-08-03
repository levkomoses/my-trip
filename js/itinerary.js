import { store } from './state.js';
import { categoryIconSvg, categoryMeta } from './categories.js';
import { openDetailSheet } from './render.js';
import { navLink } from './utils.js';

const dayTabsEl = document.getElementById('day-tabs');
const dayItemListEl = document.getElementById('day-item-list');
const addDayBtn = document.getElementById('add-day-btn');
const headingTitleEl = document.getElementById('itinerary-heading-title');
const headingSubEl = document.getElementById('itinerary-heading-sub');

const sharedPanelEl = document.getElementById('shared-itinerary-panel');
const sharedDayTabsEl = document.getElementById('shared-day-tabs');
const sharedDayItemListEl = document.getElementById('shared-day-item-list');
let activeSharedDay = null;

let itMap;
let itMarkersLayer;
let itPolyline; // personal/admin-edited day route
let itSharedPolyline; // shared (admin-recommended) day route, shown alongside it

function upIcon() {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M6 11l6-6 6 6"/></svg>';
}
function downIcon() {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M6 13l6 6 6-6"/></svg>';
}
function xIcon() {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 6l12 12M18 6 6 18"/></svg>';
}
function navIcon() {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="m3 11 17-8-8 17-2-7-7-2Z"/></svg>';
}
function editIcon() {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4l10-10-4-4L4 16Z"/></svg>';
}
function trashIcon() {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>';
}

function ensureActiveDay() {
  const days = store.activeItinerary().days;
  if (!days.find((d) => d.id === store.activeItineraryDay)) {
    store.activeItineraryDay = days[0]?.id ?? null;
  }
}

function ensureActiveSharedDay() {
  const days = store.sharedItinerary?.days || [];
  if (!days.find((d) => d.id === activeSharedDay)) {
    activeSharedDay = days.find((d) => d.itemIds.length > 0)?.id ?? days[0]?.id ?? null;
  }
}

function renderHeading() {
  if (store.isAdmin) {
    headingTitleEl.textContent = 'עריכת המסלול המשותף';
    headingSubEl.textContent = 'מה שתבנו כאן מוצג לכל מבקרי האתר, לצפייה בלבד';
  } else {
    headingTitleEl.textContent = 'תכנון ימי הטיול';
    headingSubEl.textContent = 'בחרו מקומות מהמפה או מהרשימה והוסיפו אותם ליום';
  }
}

function renderDayTabs() {
  ensureActiveDay();
  dayTabsEl.innerHTML = '';
  store.activeItinerary().days.forEach((day) => {
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.className = `day-tab ${day.id === store.activeItineraryDay ? 'is-active' : ''}`;
    tab.textContent = day.name;
    tab.addEventListener('click', () => {
      store.activeItineraryDay = day.id;
      renderAll();
    });
    dayTabsEl.appendChild(tab);
  });
}

function renderDayToolbar(day) {
  const bar = document.createElement('div');
  bar.style.cssText = 'display:flex;align-items:center;justify-content:space-between;padding:2px 2px 10px;';
  bar.innerHTML = `
    <span style="font-weight:700;font-family:var(--font-head);font-size:1.02rem">${day.name}</span>
    <span style="display:flex;gap:6px">
      <button class="btn btn-icon btn-outline" type="button" id="day-rename-btn" aria-label="שינוי שם היום">${editIcon()}</button>
      <button class="btn btn-icon btn-danger-outline" type="button" id="day-delete-btn" aria-label="מחיקת היום">${trashIcon()}</button>
    </span>
  `;
  bar.querySelector('#day-rename-btn').addEventListener('click', () => {
    const name = prompt('שם היום:', day.name);
    if (name && name.trim()) {
      store.renameDay(day.id, name.trim());
      renderAll();
    }
  });
  bar.querySelector('#day-delete-btn').addEventListener('click', () => {
    if (confirm(`למחוק את "${day.name}"?`)) {
      store.removeDay(day.id);
      renderAll();
    }
  });
  return bar;
}

function renderDayItems() {
  dayItemListEl.innerHTML = '';
  const day = store.activeItinerary().days.find((d) => d.id === store.activeItineraryDay);
  if (!day) {
    const empty = document.createElement('p');
    empty.className = 'empty-state';
    empty.textContent = 'עוד אין ימים בתכנון. לחצו על "הוספת יום" כדי להתחיל.';
    dayItemListEl.appendChild(empty);
    return;
  }

  dayItemListEl.appendChild(renderDayToolbar(day));

  if (day.itemIds.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'empty-state';
    empty.textContent = 'היום הזה עדיין ריק. פתחו מקום מהמפה או מהרשימה ולחצו "הוספה למסלול יומי".';
    dayItemListEl.appendChild(empty);
    return;
  }

  day.itemIds.forEach((itemId, idx) => {
    const item = store.itemById(itemId);
    if (!item) return;
    const meta = categoryMeta(item.category);
    const nav = navLink(item);
    const row = document.createElement('div');
    row.className = 'day-item';
    row.innerHTML = `
      <span class="day-item-badge" style="background:${meta.color}">${idx + 1}</span>
      <span class="day-item-name">${item.name}</span>
      <span class="day-item-actions">
        <a class="day-item-nav-btn ${nav.verified ? '' : 'is-unverified'}" href="${nav.url}" target="_blank" rel="noopener" title="${nav.label}" aria-label="${nav.label}">${navIcon()}</a>
        <button data-act="up" ${idx === 0 ? 'disabled style="opacity:.3"' : ''} aria-label="הזז למעלה">${upIcon()}</button>
        <button data-act="down" ${idx === day.itemIds.length - 1 ? 'disabled style="opacity:.3"' : ''} aria-label="הזז למטה">${downIcon()}</button>
        <button data-act="remove" aria-label="הסר מהיום">${xIcon()}</button>
      </span>
    `;
    row.querySelector('.day-item-name').addEventListener('click', () => openDetailSheet(item));
    row.querySelector('.day-item-nav-btn').addEventListener('click', (e) => e.stopPropagation());
    row.querySelector('[data-act="up"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (idx > 0) {
        store.reorderInDay(day.id, idx, idx - 1);
        renderAll();
      }
    });
    row.querySelector('[data-act="down"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (idx < day.itemIds.length - 1) {
        store.reorderInDay(day.id, idx, idx + 1);
        renderAll();
      }
    });
    row.querySelector('[data-act="remove"]').addEventListener('click', (e) => {
      e.stopPropagation();
      store.removeFromDay(day.id, itemId);
      renderAll();
    });
    dayItemListEl.appendChild(row);
  });
}

function addDayMarkers(day, badgeClass) {
  const points = [];
  if (!day) return points;
  day.itemIds.forEach((itemId, idx) => {
    const item = store.itemById(itemId);
    if (!item || !item.geocoded) return;
    const marker = L.marker([item.lat, item.lng], {
      icon: L.divIcon({
        className: '',
        html: `<div class="day-route-badge ${badgeClass}">${idx + 1}</div>`,
        iconSize: [26, 26],
        iconAnchor: [13, 13],
      }),
    });
    marker.on('click', () => openDetailSheet(item));
    marker.bindTooltip(item.name, { direction: 'top' });
    itMarkersLayer.addLayer(marker);
    points.push([item.lat, item.lng]);
  });
  return points;
}

// One shared map for both the personal/admin-edited day (below) and, for
// non-admin visitors, the admin-recommended day (above) — shown together so
// there's a single source of truth instead of two separate map widgets.
function renderDayMap() {
  if (!itMap) return;
  itMarkersLayer.clearLayers();
  if (itPolyline) {
    itMap.removeLayer(itPolyline);
    itPolyline = null;
  }
  if (itSharedPolyline) {
    itMap.removeLayer(itSharedPolyline);
    itSharedPolyline = null;
  }

  let points = [];

  if (!store.isAdmin) {
    const sharedDay = (store.sharedItinerary?.days || []).find((d) => d.id === activeSharedDay);
    const sharedPoints = addDayMarkers(sharedDay, 'day-route-badge-shared');
    if (sharedPoints.length >= 2) {
      itSharedPolyline = L.polyline(sharedPoints, { color: '#2E6E8E', weight: 3, dashArray: '6 6', opacity: 0.85 }).addTo(itMap);
    }
    points = points.concat(sharedPoints);
  }

  const day = store.activeItinerary().days.find((d) => d.id === store.activeItineraryDay);
  const personalPoints = addDayMarkers(day, '');
  if (personalPoints.length >= 2) {
    itPolyline = L.polyline(personalPoints, { color: '#c1502e', weight: 3, dashArray: '6 6', opacity: 0.85 }).addTo(itMap);
  }
  points = points.concat(personalPoints);

  if (points.length > 0) {
    itMap.fitBounds(L.latLngBounds(points).pad(0.25), { maxZoom: 13 });
  } else {
    itMap.setView([45.918, 6.6075], 10);
  }
}

function renderAll() {
  renderHeading();
  ensureActiveSharedDay();
  renderDayTabs();
  renderDayItems();
  renderDayMap();
  renderSharedItinerary();
}

// ---- shared (admin-curated) itinerary list, shown read-only to non-admin
// visitors only — while logged in as admin, the main planner below IS this
// same data, editable directly, so showing it a second time would be
// redundant. Its route is drawn on the single map above (see renderDayMap).

function renderSharedItinerary() {
  if (store.isAdmin) {
    sharedPanelEl.hidden = true;
    return;
  }

  const days = store.sharedItinerary?.days || [];
  const hasContent = days.some((d) => d.itemIds.length > 0);
  sharedPanelEl.hidden = !hasContent;
  if (!hasContent) return;

  sharedDayTabsEl.innerHTML = '';
  days.forEach((day) => {
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.className = `day-tab ${day.id === activeSharedDay ? 'is-active' : ''}`;
    tab.textContent = day.name;
    tab.addEventListener('click', () => {
      activeSharedDay = day.id;
      renderAll();
    });
    sharedDayTabsEl.appendChild(tab);
  });

  const day = days.find((d) => d.id === activeSharedDay);
  sharedDayItemListEl.innerHTML = '';
  if (!day || day.itemIds.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'empty-state';
    empty.textContent = 'אין עדיין מקומות ליום הזה.';
    sharedDayItemListEl.appendChild(empty);
    return;
  }
  day.itemIds.forEach((itemId, idx) => {
    const item = store.itemById(itemId);
    if (!item) return;
    const meta = categoryMeta(item.category);
    const nav = navLink(item);
    const row = document.createElement('div');
    row.className = 'day-item';
    row.innerHTML = `
      <span class="day-item-badge" style="background:${meta.color}">${idx + 1}</span>
      <span class="day-item-name">${item.name}</span>
      <span class="day-item-actions">
        <a class="day-item-nav-btn ${nav.verified ? '' : 'is-unverified'}" href="${nav.url}" target="_blank" rel="noopener" title="${nav.label}" aria-label="${nav.label}">${navIcon()}</a>
      </span>
    `;
    row.querySelector('.day-item-name').addEventListener('click', () => openDetailSheet(item));
    row.querySelector('.day-item-nav-btn').addEventListener('click', (e) => e.stopPropagation());
    sharedDayItemListEl.appendChild(row);
  });
}

export function initItinerary() {
  itMap = L.map('itinerary-map', { zoomControl: false }).setView([45.918, 6.6075], 10);
  L.control.zoom({ position: 'bottomleft' }).addTo(itMap);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 18,
    attribution: '&copy; OpenStreetMap contributors',
  }).addTo(itMap);
  itMarkersLayer = L.layerGroup().addTo(itMap);

  addDayBtn.addEventListener('click', () => {
    const day = store.addDay();
    store.activeItineraryDay = day.id;
    renderAll();
  });

  store.on('items', renderAll);
  store.on('itinerary', renderAll);
  store.on('itinerary-changed', renderAll);
  store.on('shared-state', renderAll);
  store.on('admin-session', () => {
    store.activeItineraryDay = null;
    renderAll();
  });
  store.on('tab', (tab) => {
    if (tab === 'itinerary') {
      setTimeout(() => {
        itMap.invalidateSize();
        renderDayMap();
      }, 50);
    }
  });

  renderAll();
}
