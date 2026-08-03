import { store } from './state.js';
import { categoryMeta, categoryIconSvg } from './categories.js';
import { driveTimeLabel, websiteLink, navLink } from './utils.js';
import { openSheet, closeSheet } from './sheets.js';

const DIFFICULTY_LABEL = { Easy: 'קלה', Moderate: 'בינונית', Hard: 'קשה' };

function walkHoursLabel(hours) {
  return hours < 1 ? `${Math.round(hours * 60)} דק'` : `${hours} שע'`;
}

function starIcon() {
  return '<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"><path d="m12 4.5 2.4 4.9 5.4.8-3.9 3.8.9 5.4-4.8-2.6-4.8 2.6.9-5.4-3.9-3.8 5.4-.8Z"/></svg>';
}
function starOutlineIcon() {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="m12 4.5 2.4 4.9 5.4.8-3.9 3.8.9 5.4-4.8-2.6-4.8 2.6.9-5.4-3.9-3.8 5.4-.8Z"/></svg>';
}
function clockIcon() {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>';
}
function walkIcon() {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="13" cy="4.5" r="1.6" fill="currentColor" stroke="none"/><path d="M10.5 21l1.5-5.5-2-2 .7-4.5c1.3-1 2.6-1.2 4-.3l2.3 1.6M12 15.5l3.5 1.5 1.5 4M10.8 9l-3.3 1.2-1 3.3"/></svg>';
}
function carIcon() {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 16V11l2-5h12l2 5v5"/><path d="M4 16h16M7 16v2M17 16v2"/><circle cx="7.5" cy="16" r="1.2" fill="currentColor" stroke="none"/><circle cx="16.5" cy="16" r="1.2" fill="currentColor" stroke="none"/></svg>';
}
function coinIcon() {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 8v8M9.5 15c0 1.1 1 1.5 2.5 1.5s2.5-.6 2.5-1.6-1-1.3-2.5-1.6-2.5-.6-2.5-1.6S10.9 10 12.4 10s2.1.4 2.1 1"/></svg>';
}
function pinOffIcon() {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-6.5-6-6.5-11A6.5 6.5 0 0 1 18 8.4"/><path d="M18.5 18.5 21 21M2 2l20 20"/><circle cx="12" cy="9.5" r="2.3"/></svg>';
}
function navIcon() {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="m3 11 17-8-8 17-2-7-7-2Z"/></svg>';
}
function adminPickIcon() {
  return starIcon();
}
function adminPickBadgeHtml(item) {
  // While logged in as admin, the star itself already IS the shared pick —
  // showing this badge too would just double up on the same signal.
  return !store.isAdmin && store.isSharedFavorite(item.id)
    ? `<span class="admin-pick-badge" title="מומלץ על ידי המארגן">${adminPickIcon()}</span>`
    : '';
}
function linkIcon() {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M10 14 20 4M14 4h6v6M19 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h5"/></svg>';
}

function statPills(item) {
  const pills = [];
  if (item.drive_min != null) {
    pills.push(`<span class="stat-pill">${carIcon()}<b>${item.drive_min}</b> דק' נסיעה</span>`);
  }
  if (item.source === 'trail') {
    pills.push(`<span class="stat-pill">${walkIcon()}<b>${walkHoursLabel(item.meta.walk_hours)}</b> הליכה</span>`);
    pills.push(`<span class="stat-pill">רמת קושי: <b>${DIFFICULTY_LABEL[item.meta.difficulty] || item.meta.difficulty}</b></span>`);
    if (item.meta.rating) {
      pills.push(`<span class="stat-pill">⭐ <b>${item.meta.rating}</b> (${item.meta.rating_count})</span>`);
    }
    if (item.meta.extra_cost) {
      pills.push(`<span class="stat-pill">${coinIcon()}${item.meta.extra_cost}</span>`);
    }
  }
  if (item.source === 'viewpoint') {
    if (item.meta.walk_min != null) pills.push(`<span class="stat-pill">${clockIcon()}<b>${item.meta.walk_min}</b> דק' הליכה מהחניה</span>`);
    if (item.meta.cost) pills.push(`<span class="stat-pill">${coinIcon()}${item.meta.cost}</span>`);
  }
  if (item.source === 'attraction') {
    if (item.meta.type) pills.push(`<span class="stat-pill">${item.meta.type}</span>`);
    if (item.meta.cost) pills.push(`<span class="stat-pill">${coinIcon()}${item.meta.cost}</span>`);
  }
  if (item.source === 'shopping') {
    if (item.meta.type) pills.push(`<span class="stat-pill">${item.meta.type}</span>`);
    if (item.meta.hours && item.meta.hours.length) {
      pills.push(`<span class="stat-pill">${clockIcon()}${item.meta.hours[0]}</span>`);
    }
  }
  return pills.join('');
}

function isPaidItem(item) {
  if (item.source === 'trail') return !!item.meta.extra_cost;
  if (item.source === 'attraction' || item.source === 'viewpoint') return !!item.meta.cost;
  return false;
}

function quickStatsHtml(item) {
  const parts = [];
  if (item.drive_min != null) {
    parts.push(`<span class="qstat">${carIcon()}${item.drive_min} דק'</span>`);
  }
  if (item.source === 'trail') {
    const diffLabel = DIFFICULTY_LABEL[item.meta.difficulty] || item.meta.difficulty;
    if (diffLabel) parts.push(`<span class="qstat qstat-diff">${diffLabel}</span>`);
    if (item.meta.walk_hours != null) parts.push(`<span class="qstat">${walkIcon()}${walkHoursLabel(item.meta.walk_hours)}</span>`);
    if (item.meta.rating) {
      parts.push(`<span class="qstat">⭐ ${item.meta.rating}</span>`);
    }
  }
  if (isPaidItem(item)) {
    const costText = (item.source === 'trail' ? item.meta.extra_cost : item.meta.cost) || '';
    const safeCost = costText.replace(/"/g, '&quot;');
    parts.push(`<span class="qstat qstat-coin" title="${safeCost}">${coinIcon()}</span>`);
  }
  return parts.join('');
}

function tagsRow(item) {
  const tags = [];
  const link = websiteLink(item);
  tags.push(
    link.official
      ? `<span class="tag tag-official">🔗 אתר רשמי</span>`
      : `<span class="tag tag-unofficial">🔍 ללא אתר רשמי</span>`
  );
  if (!item.geocoded) {
    tags.push(`<span class="tag tag-warn">${''}⚠️ מיקום לא מאומת</span>`);
  }
  return tags.join('');
}

export function createCardEl(item) {
  const meta = categoryMeta(item.category);
  const el = document.createElement('article');
  el.className = 'card';
  el.dataset.itemId = item.id;
  el.innerHTML = `
    <div class="card-icon" style="background:${meta.color}">${categoryIconSvg(item.category)}<span class="card-number-badge">${item.number}</span></div>
    <div class="card-body">
      <div class="card-title-row">
        <span class="card-title">${item.name}</span>
        <span class="card-title-actions">
          ${adminPickBadgeHtml(item)}
          ${(() => {
            const nav = navLink(item);
            return `<a class="card-nav-btn ${nav.verified ? '' : 'is-unverified'}" href="${nav.url}" target="_blank" rel="noopener" aria-label="${nav.label}" title="${nav.label}">${navIcon()}</a>`;
          })()}
          <button class="card-fav-btn ${store.isFavorite(item.id) ? 'is-fav' : ''}" type="button" aria-label="${store.isFavorite(item.id) ? 'הסר ממועדפים' : 'הוסף למועדפים'}">
            ${store.isFavorite(item.id) ? starIcon() : starOutlineIcon()}
          </button>
        </span>
      </div>
      <div class="card-quick-stats">${quickStatsHtml(item)}</div>
      ${item.desc ? `<p class="card-desc">${item.desc}</p>` : ''}
      <div class="card-meta-row">${tagsRow(item)}</div>
    </div>
  `;
  const favBtn = el.querySelector('.card-fav-btn');
  favBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    store.toggleFavorite(item.id);
    const nowFav = store.isFavorite(item.id);
    favBtn.classList.toggle('is-fav', nowFav);
    favBtn.innerHTML = nowFav ? starIcon() : starOutlineIcon();
    favBtn.setAttribute('aria-label', nowFav ? 'הסר ממועדפים' : 'הוסף למועדפים');
  });

  el.querySelector('.card-nav-btn')?.addEventListener('click', (e) => e.stopPropagation());
  el.addEventListener('click', () => {
    openDetailSheet(item);
    store.emit('item-focus', item);
  });

  if (window.matchMedia('(hover: hover)').matches) {
    el.addEventListener('mouseenter', () => store.emit('item-hover', item.id));
    el.addEventListener('mouseleave', () => store.emit('item-unhover', item.id));
  }

  return el;
}

function exportIcon() {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v13m0 0-4-4m4 4 4-4"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg>';
}
function copyIcon() {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
}
function checkIcon() {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 5 5L20 7"/></svg>';
}

const EXPORT_HEADER = ['#', 'שם', 'תיאור', 'קטגוריה', "זמן נסיעה (דק')", 'קישור ניווט'];

function itemToExportRow(item) {
  const meta = categoryMeta(item.category);
  const nav = navLink(item);
  return [item.number, item.name, item.desc || '', meta.label, item.drive_min ?? '', nav.url];
}

function itemsToTsv(items) {
  const lines = [EXPORT_HEADER, ...items.map(itemToExportRow)];
  return lines.map((r) => r.map((cell) => String(cell).replace(/\t/g, ' ').replace(/\r?\n/g, ' ')).join('\t')).join('\n');
}

function itemsToCsv(items) {
  const esc = (v) => `"${String(v).replace(/"/g, '""')}"`;
  const lines = [EXPORT_HEADER, ...items.map(itemToExportRow)];
  // Leading BOM so Excel opens the UTF-8 (Hebrew) text correctly instead of mangling it.
  return '﻿' + lines.map((r) => r.map(esc).join(',')).join('\r\n');
}

function downloadCsv(items) {
  const blob = new Blob([itemsToCsv(items)], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `קורדון-רשימה-${items.length}-מקומות.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function createTableEl(items) {
  const wrap = document.createElement('div');
  wrap.className = 'data-table-wrap';

  const toolbar = document.createElement('div');
  toolbar.className = 'data-table-toolbar';
  toolbar.innerHTML = `
    <button class="dt-export-btn" id="dt-copy-btn" type="button">${copyIcon()}<span>העתקה (להדבקה באקסל)</span></button>
    <button class="dt-export-btn" id="dt-csv-btn" type="button">${exportIcon()}<span>הורדת CSV</span></button>
  `;
  toolbar.querySelector('#dt-copy-btn').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    try {
      await navigator.clipboard.writeText(itemsToTsv(items));
      const original = btn.innerHTML;
      btn.innerHTML = `${checkIcon()}<span>הועתק!</span>`;
      setTimeout(() => { btn.innerHTML = original; }, 1600);
    } catch {
      alert('ההעתקה נכשלה — ייתכן שהדפדפן חוסם גישה ללוח. אפשר להשתמש בכפתור "הורדת CSV" במקום.');
    }
  });
  toolbar.querySelector('#dt-csv-btn').addEventListener('click', () => downloadCsv(items));
  wrap.appendChild(toolbar);

  const rows = items
    .map((item) => {
      const meta = categoryMeta(item.category);
      const nav = navLink(item);
      const isFav = store.isFavorite(item.id);
      return `
        <tr data-item-id="${item.id}">
          <td class="dt-num"><span class="card-number-badge" style="position:static;border:none">${item.number}</span></td>
          <td class="dt-name">
            <div class="dt-name-title">${adminPickBadgeHtml(item)}${item.name}</div>
            ${item.desc ? `<div class="dt-name-desc">${item.desc}</div>` : ''}
          </td>
          <td class="dt-cat"><span class="dt-cat-dot" style="background:${meta.color}"></span>${meta.label}</td>
          <td class="dt-drive">${item.drive_min != null ? item.drive_min + " דק'" : '—'}</td>
          <td class="dt-actions">
            <button class="dt-fav-btn ${isFav ? 'is-fav' : ''}" type="button" aria-label="${isFav ? 'הסר ממועדפים' : 'הוסף למועדפים'}">${isFav ? starIcon() : starOutlineIcon()}</button>
            <a class="dt-nav-btn ${nav.verified ? '' : 'is-unverified'}" href="${nav.url}" target="_blank" rel="noopener" title="${nav.label}" aria-label="${nav.label}">${navIcon()}</a>
          </td>
        </tr>`;
    })
    .join('');
  const tableScroll = document.createElement('div');
  tableScroll.className = 'data-table-scroll';
  tableScroll.innerHTML = `
    <table class="data-table">
      <thead><tr><th>#</th><th>שם</th><th>קטגוריה</th><th>נסיעה</th><th>פעולות</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
  `;
  wrap.appendChild(tableScroll);

  wrap.querySelectorAll('tbody tr').forEach((row) => {
    const item = items.find((it) => it.id === row.dataset.itemId);
    row.addEventListener('click', () => {
      openDetailSheet(item);
      store.emit('item-focus', item);
    });
  });
  wrap.querySelectorAll('.dt-fav-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = e.currentTarget.closest('tr').dataset.itemId;
      store.toggleFavorite(id);
      const nowFav = store.isFavorite(id);
      btn.classList.toggle('is-fav', nowFav);
      btn.innerHTML = nowFav ? starIcon() : starOutlineIcon();
      btn.setAttribute('aria-label', nowFav ? 'הסר ממועדפים' : 'הוסף למועדפים');
    });
  });
  wrap.querySelectorAll('.dt-nav-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => e.stopPropagation());
  });

  return wrap;
}

export function flashCard(itemId) {
  const card = document.querySelector(`.card[data-item-id="${itemId}"]`);
  if (!card) return;
  card.scrollIntoView({ block: 'center', behavior: 'smooth' });
  card.classList.add('card-is-highlighted');
  setTimeout(() => card.classList.remove('card-is-highlighted'), 1800);
}

export function initRenderSync() {
  store.on('marker-focus', (item) => flashCard(item.id));
}

function renderDayChips(item, container) {
  container.innerHTML = '';
  if (store.activeItinerary().days.length === 0) {
    const btn = document.createElement('button');
    btn.className = 'btn btn-outline btn-sm';
    btn.type = 'button';
    btn.textContent = '+ יצירת יום ראשון והוספה אליו';
    btn.addEventListener('click', () => {
      const day = store.addDay();
      store.addToDay(day.id, item.id);
      renderDayChips(item, container);
      store.emit('itinerary-changed');
    });
    container.appendChild(btn);
    return;
  }
  store.activeItinerary().days.forEach((day) => {
    const inDay = day.itemIds.includes(item.id);
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = `day-add-chip ${inDay ? 'is-in' : ''}`;
    chip.textContent = (inDay ? '✓ ' : '+ ') + day.name;
    chip.addEventListener('click', () => {
      if (inDay) store.removeFromDay(day.id, item.id);
      else store.addToDay(day.id, item.id);
      renderDayChips(item, container);
      store.emit('itinerary-changed');
    });
    container.appendChild(chip);
  });
}

export function openDetailSheet(item) {
  const sheet = document.getElementById('detail-sheet');
  const body = document.getElementById('detail-sheet-body');
  const meta = categoryMeta(item.category);
  const link = websiteLink(item);
  const nav = navLink(item);
  const isFav = store.isFavorite(item.id);

  body.innerHTML = `
    <div class="detail-head">
      <div class="detail-icon" style="background:${meta.color}">${categoryIconSvg(item.category)}</div>
      <div style="flex:1;min-width:0">
        <div class="detail-title">${adminPickBadgeHtml(item)}${item.name}</div>
        <div class="detail-sub">${meta.label}${item.geocoded ? '' : ' · ' + pinOffIcon() + ' מיקום לא מאומת'}</div>
      </div>
      <button class="detail-fav-btn ${isFav ? 'is-fav' : ''}" type="button" aria-label="${isFav ? 'הסר ממועדפים' : 'הוסף למועדפים'}">
        ${isFav ? starIcon() : starOutlineIcon()}
      </button>
    </div>
    ${item.desc ? `<p class="detail-desc">${item.desc}</p>` : ''}
    <div class="detail-stats">${statPills(item)}</div>
    <div class="detail-actions">
      <a class="btn ${nav.verified ? 'btn-primary' : 'btn-outline'}" href="${nav.url}" target="_blank" rel="noopener">${nav.verified ? '' : pinOffIcon()}${navIcon()} ${nav.label}</a>
      <a class="btn btn-outline" href="${link.url}" target="_blank" rel="noopener">${linkIcon()} ${link.label}</a>
    </div>
    ${nav.verified ? '' : '<p class="detail-nav-note">⚠️ אין לנו קואורדינטות מאומתות למקום הזה — הכפתור פותח חיפוש לפי שם ב-Google Maps, לא ניווט מדויק.</p>'}
    <div class="detail-itinerary-add">
      <h3>הוספה למסלול יומי</h3>
      <div class="day-add-row" id="detail-day-chips"></div>
    </div>
  `;

  const favBtn = body.querySelector('.detail-fav-btn');
  favBtn.addEventListener('click', () => {
    store.toggleFavorite(item.id);
    const nowFav = store.isFavorite(item.id);
    favBtn.classList.toggle('is-fav', nowFav);
    favBtn.innerHTML = nowFav ? starIcon() : starOutlineIcon();
    favBtn.setAttribute('aria-label', nowFav ? 'הסר ממועדפים' : 'הוסף למועדפים');
    store.emit('favorites-card-sync', item.id);
  });

  renderDayChips(item, body.querySelector('#detail-day-chips'));

  openSheet(sheet);
}

export { closeSheet };
