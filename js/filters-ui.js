import { store } from './state.js';
import { CATEGORIES, categoryMeta, categoryIconSvg, SOURCE_META } from './categories.js';
import { debounce } from './utils.js';
import { openSheet, closeSheet } from './sheets.js';
import { openDetailSheet } from './render.js';

const sourceChipRow = document.getElementById('source-chip-row');
const categoryChipRow = document.getElementById('category-chip-row');
const filterSheet = document.getElementById('filter-sheet');
const filterSheetBody = document.getElementById('filter-sheet-body');
const filterCountEl = document.getElementById('filter-count');
const searchInput = document.getElementById('search-input');
const searchClear = document.getElementById('search-clear');
const suggestEl = document.getElementById('search-suggestions');

const DRIVE_MAX_MIN = 180; // 3 hours
const DRIVE_STEP_MIN = 30;
const DIFFICULTIES = [
  { key: 'Easy', label: 'קלה' },
  { key: 'Moderate', label: 'בינונית' },
  { key: 'Hard', label: 'קשה' },
];

const STAR_ICON_SVG =
  '<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"><path d="m12 4.5 2.4 4.9 5.4.8-3.9 3.8.9 5.4-4.8-2.6-4.8 2.6.9-5.4-3.9-3.8 5.4-.8Z"/></svg>';

function renderSourceChips() {
  sourceChipRow.innerHTML = '';

  // Placed first (not appended after the 4 source chips) so it's always
  // immediately visible without needing to scroll the row — on mobile the
  // 4 source chips alone already fill/overflow the width.
  const favChip = document.createElement('button');
  favChip.type = 'button';
  favChip.className = `chip chip-fav ${store.filters.favoritesOnly ? 'is-active' : ''}`;
  favChip.innerHTML = `${STAR_ICON_SVG}<span>מועדפים</span>`;
  favChip.addEventListener('click', () => {
    store.updateFilters({ favoritesOnly: !store.filters.favoritesOnly });
  });
  sourceChipRow.appendChild(favChip);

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
        <button type="button" class="chip-outline ${store.filters.favoritesOnly ? 'is-active' : ''}" id="fg-fav">${STAR_ICON_SVG}<span>מועדפים בלבד</span></button>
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
      <h3>מרחק נסיעה (בדק') מקורדון</h3>
      <div class="range-row">
        <input type="range" id="fg-drive" min="0" max="${DRIVE_MAX_MIN}" step="${DRIVE_STEP_MIN}" value="${store.filters.maxDrive ?? DRIVE_MAX_MIN}" />
        <span class="range-value" id="fg-drive-value">${store.filters.maxDrive == null ? 'ללא הגבלה' : store.filters.maxDrive + " דק'"}</span>
      </div>
    </div>
  `;

  filterSheetBody.querySelectorAll('#fg-categories button[data-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      store.toggleSetMember('categories', btn.dataset.cat);
      btn.classList.toggle('is-active');
    });
  });

  filterSheetBody.querySelector('#fg-fav').addEventListener('click', (e) => {
    store.updateFilters({ favoritesOnly: !store.filters.favoritesOnly });
    e.currentTarget.classList.toggle('is-active');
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
    const capped = v >= DRIVE_MAX_MIN;
    driveValue.textContent = capped ? 'ללא הגבלה' : `${v} דק'`;
    store.updateFilters({ maxDrive: capped ? null : v });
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

function computeSuggestions(query) {
  const raw = query.trim();
  if (!raw) return [];
  if (/^\d+$/.test(raw)) {
    return store.items
      .filter((it) => String(it.number).includes(raw))
      .sort((a, b) => {
        const aStarts = String(a.number).startsWith(raw) ? 0 : 1;
        const bStarts = String(b.number).startsWith(raw) ? 0 : 1;
        return aStarts !== bStarts ? aStarts - bStarts : a.number - b.number;
      })
      .slice(0, 8);
  }
  const q = raw.toLowerCase();
  return store.items
    .filter((it) => {
      const haystack = [it.name, it.desc, it.category, it.meta?.type].filter(Boolean).join(' ').toLowerCase();
      return haystack.includes(q);
    })
    .sort((a, b) => {
      const aStarts = a.name.toLowerCase().startsWith(q) ? 0 : 1;
      const bStarts = b.name.toLowerCase().startsWith(q) ? 0 : 1;
      return aStarts - bStarts;
    })
    .slice(0, 8);
}

function hideSuggestions() {
  suggestEl.hidden = true;
  suggestEl.innerHTML = '';
}

function selectSuggestion(item) {
  searchInput.value = item.name;
  searchClear.hidden = false;
  store.updateFilters({ search: item.name });
  hideSuggestions();
  searchInput.blur();
  openDetailSheet(item);
  store.emit('item-focus', item);
}

function renderSuggestions(list) {
  if (!list.length) return hideSuggestions();
  suggestEl.innerHTML = list
    .map((it) => {
      const meta = categoryMeta(it.category);
      return `
        <div class="search-suggestion-item" data-id="${it.id}">
          <span class="search-suggestion-icon" style="background:${meta.color}">${categoryIconSvg(it.category)}</span>
          <span class="search-suggestion-text">
            <span class="search-suggestion-name">${it.name}</span>
            <span class="search-suggestion-meta">${meta.label}</span>
          </span>
          <span class="search-suggestion-number">#${it.number}</span>
        </div>`;
    })
    .join('');
  suggestEl.hidden = false;
  suggestEl.querySelectorAll('.search-suggestion-item').forEach((el) => {
    el.addEventListener('click', () => {
      const item = store.itemById(el.dataset.id);
      if (item) selectSuggestion(item);
    });
  });
}

export function initFilters() {
  store.on('items', () => {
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
    const val = e.target.value;
    searchClear.hidden = !val;
    renderSuggestions(computeSuggestions(val));
    doSearch(val);
  });
  searchInput.addEventListener('focus', () => {
    if (searchInput.value.trim()) renderSuggestions(computeSuggestions(searchInput.value));
  });
  searchInput.addEventListener('blur', () => {
    // Delay so a tap on a suggestion (which also blurs the input) still registers as a click.
    setTimeout(hideSuggestions, 150);
  });
  searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') hideSuggestions();
  });
  searchClear.addEventListener('click', () => {
    searchInput.value = '';
    searchClear.hidden = true;
    hideSuggestions();
    store.updateFilters({ search: '' });
    searchInput.focus();
  });
}
