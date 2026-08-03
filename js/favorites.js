import { store } from './state.js';
import { createCardEl, createTableEl } from './render.js';

const resultsEl = document.getElementById('favorites-results');
const emptyEl = document.getElementById('favorites-empty');

function render() {
  const favItems = store.items.filter((it) => store.isFavoriteOrShared(it.id));
  resultsEl.innerHTML = '';
  resultsEl.classList.toggle('card-grid', store.viewMode === 'cards');
  emptyEl.hidden = favItems.length > 0;
  if (favItems.length === 0) return;
  if (store.viewMode === 'table') {
    resultsEl.appendChild(createTableEl(favItems));
    return;
  }
  const frag = document.createDocumentFragment();
  favItems.forEach((item) => frag.appendChild(createCardEl(item)));
  resultsEl.appendChild(frag);
}

export function initFavorites() {
  store.on('items', render);
  store.on('favorites', render);
  store.on('favorites-card-sync', render);
  store.on('view-mode', render);
  store.on('shared-state', render);
  store.on('admin-session', render);
}
