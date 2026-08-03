import { store } from './state.js';
import { matchesFilters, sortByTrailMode } from './utils.js';
import { createCardEl, createTableEl } from './render.js';

const resultsEl = document.getElementById('list-results');
const metaEl = document.getElementById('list-meta');

function render() {
  let filtered = store.items.filter((it) => matchesFilters(it, store.filters, (id) => store.isFavoriteOrShared(id)));
  filtered = sortByTrailMode(filtered, store.trailSort);
  metaEl.textContent = `מציג ${filtered.length} מתוך ${store.items.length} מקומות`;
  resultsEl.innerHTML = '';
  resultsEl.classList.toggle('card-grid', store.viewMode === 'cards');
  if (filtered.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'empty-state';
    empty.textContent = 'לא נמצאו מקומות תואמים. נסו לשנות את המסננים או את החיפוש.';
    resultsEl.appendChild(empty);
    return;
  }
  if (store.viewMode === 'table') {
    resultsEl.appendChild(createTableEl(filtered));
    return;
  }
  const frag = document.createDocumentFragment();
  filtered.forEach((item) => frag.appendChild(createCardEl(item)));
  resultsEl.appendChild(frag);
}

export function initList() {
  store.on('items', render);
  store.on('filters', render);
  store.on('favorites', render);
  store.on('trail-sort', render);
  store.on('view-mode', render);
  store.on('shared-state', render);
  store.on('admin-session', render);
}
