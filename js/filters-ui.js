import { store } from './state.js';
import { CATEGORIES, categoryMeta, categoryIconSvg, SOURCE_META } from './categories.js';
import { debounce } from './utils.js';
import { openSheet, closeSheet } from './sheets.js';

const sourceChipRow = document.getElementById('source-chip-row');
const categoryChipRow = document.getElementById('category-chip-row');
const filterSheet = document.getElementById('filter-sheet');
const filterSheetBody = document.getElementById('filter-sheet-body');
const filterCountEl = document.getElementById('filter-count');
const searchInput = document.getElementById('search-input');
const searchClear = document.getElementById('search-clear');

let maxDriveOverall = 90;
const DIFFICULTIES = [
  { key: 'Easy', label: 'קלה' },
  { key: 'Moderate', label: 'בינונית' },
];

function renderSourceChips() {
  sourceChipRow.innerHTML = '';
  Object.entries(SOURCE_META).forEach(([key, meta]) => {
    const count = store.items.filter((it) => it.source === key).length;
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = `chip ${store.filters.sources.has(key) ? 'is-active' : ''}`;
    chip.innerHTML = `${categoryIconSvg(meta.icon)}<span>${meta.label}</span><span class="chip-count">(${count})</span>`;
    chip.addEventListener('click', () => {
      store.toggleSetMember('sources', key);
    });
    sourceChipRow.appendChild(chip);
  });
}

function categoryCountsForActiveSources() {
  const counts = new Map();
  store.items
    .filter((it) => store.filters.sources.has(it.source))
    .forEach((it) => counts.set(it.category, (counts.get(it.category) || 0) + 1));
  return counts;
}

function renderCategoryChipRow() {
  const counts = categoryCountsForActiveSources();
  const categoryKeys = [...counts.keys()].sort((a, b) => counts.get(b) - counts.get(a));
  categoryChipRow.innerHTML = categoryKeys
    .map((key) => {
      const meta = categoryMeta(key);
      const active = store.filters.categories.has(key);
      return `<button type="button" class="chip chip-sm ${active ? 'is-active' : ''}" data-cat="${key}">${categoryIconSvg(key)}<span>${meta.label}</span><span class="chip-count">(${counts.get(key)})</span></button>`;
    })
    .join('');
  categoryChipRow.querySelectorAll('button').forEach((btn) => {
    btn.addEventListener('click', () => store.toggleSetMember('categories', btn.dataset.cat));
  });
}

function renderFilterSheetBody() {
  const counts = categoryCountsForActiveSources();
  const categoryKeys = [...counts.keys()].sort((a, b) => counts.get(b) - counts.get(a));
  const showDifficulty = store.filters.sources.has('trail');

  filterSheetBody.innerHTML = `
    <div class="filter-group">
      <h3>קטגוריה</h3>
      <div class="chip-wrap" id="fg-categories">
        ${categoryKeys
          .map((key) => {
            const meta = categoryMeta(key);
            const active = store.filters.categories.has(key);
            return `<button type="button" class="chip-outline ${active ? 'is-active' : ''}" data-cat="${key}">${categoryIconSvg(key)}<span>${meta.label} (${counts.get(key)})</span></button>`;
          })
          .join('')}
      </div>
    </div>

    ${showDifficulty ? `
    <div class="filter-group">
      <h3>רמת קושי (מסלולים)</h3>
      <div class="chip-wrap" id="fg-difficulty">
        ${DIFFICULTIES.map(
          (d) => `<button type="button" class="chip-outline ${store.filters.difficulty.has(d.key) ? 'is-active' : ''}" data-diff="${d.key}">${d.label}</button>`
        ).join('')}
      </div>
    </div>` : ''}

    <div class="filter-group">
      <h3>עד כמה זמן נסיעה מקורדון</h3>
      <div class="range-row">
        <input type="range" id="fg-drive" min="0" max="${maxDriveOverall}" step="5" value="${store.filters.maxDrive ?? maxDriveOverall}" />
        <span class="range-value" id="fg-drive-value">${store.filters.maxDrive == null ? 'ללא הגבלה' : store.filters.maxDrive + " דק'"}</span>
      </div>
    </div>

    <div class="filter-group">
      <div class="switch-row">
        <h3 style="margin:0">מועדפים בלבד</h3>
        <label class="switch">
          <input type="checkbox" id="fg-fav" ${store.filters.favoritesOnly ? 'checked' : ''} />
          <span class="switch-track"></span>
        </label>
      </div>
    </div>
  `;

  filterSheetBody.querySelectorAll('#fg-categories button').forEach((btn) => {
    btn.addEventListener('click', () => {
      store.toggleSetMember('categories', btn.dataset.cat);
      btn.classList.toggle('is-active');
    });
  });

  filterSheetBody.querySelectorAll('#fg-difficulty button').forEach((btn) => {
    btn.addEventListener('click', () => {
      store.toggleSetMember('difficulty', btn.dataset.diff);
      btn.classList.toggle('is-active');
    });
  });

  const driveInput = filterSheetBody.querySelector('#fg-drive');
  const driveValue = filterSheetBody.querySelector('#fg-drive-value');
  driveInput.addEventListener('input', () => {
    const v = Number(driveInput.value);
    const capped = v >= maxDriveOverall;
    driveValue.textContent = capped ? 'ללא הגבלה' : `${v} דק'`;
    store.updateFilters({ maxDrive: capped ? null : v });
  });

  filterSheetBody.querySelector('#fg-fav').addEventListener('change', (e) => {
    store.updateFilters({ favoritesOnly: e.target.checked });
  });
}

function updateFilterCount() {
  const f = store.filters;
  let n = 0;
  if (f.sources.size < 4) n++;
  n += f.categories.size;
  n += f.difficulty.size;
  if (f.maxDrive != null) n++;
  if (f.favoritesOnly) n++;
  filterCountEl.hidden = n === 0;
  filterCountEl.textContent = n;
}

export function initFilters() {
  store.on('items', () => {
    maxDriveOverall = Math.max(...store.items.map((it) => it.drive_min || 0), 60);
    maxDriveOverall = Math.ceil(maxDriveOverall / 5) * 5;
    renderSourceChips();
    renderCategoryChipRow();
    renderFilterSheetBody();
  });

  store.on('filters', () => {
    renderSourceChips();
    renderCategoryChipRow();
    renderFilterSheetBody();
    updateFilterCount();
  });

  document.getElementById('filter-open-btn').addEventListener('click', () => {
    renderFilterSheetBody();
    openSheet(filterSheet);
  });
  document.getElementById('filter-apply-btn').addEventListener('click', () => closeSheet(filterSheet));
  document.getElementById('filter-reset-btn').addEventListener('click', () => store.resetFilters());

  const doSearch = debounce((val) => store.updateFilters({ search: val }), 180);
  searchInput.addEventListener('input', (e) => {
    searchClear.hidden = !e.target.value;
    doSearch(e.target.value);
  });
  searchClear.addEventListener('click', () => {
    searchInput.value = '';
    searchClear.hidden = true;
    store.updateFilters({ search: '' });
    searchInput.focus();
  });
}
