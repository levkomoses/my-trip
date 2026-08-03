import { store } from './state.js';
import { debounce } from './utils.js';

const panel = document.getElementById('trail-sort-panel');
const segEl = document.getElementById('trail-sort-segments');
const destPicker = document.getElementById('trail-destination-picker');
const pickBtn = document.getElementById('pick-destination-map-btn');
const searchInput = document.getElementById('destination-search-input');
const resultsEl = document.getElementById('destination-search-results');
const destCurrent = document.getElementById('destination-current');
const destCurrentLabel = document.getElementById('destination-current-label');
const clearBtn = document.getElementById('destination-clear-btn');
const difficultySeg = document.getElementById('seg-difficulty');

function updatePanelVisibility() {
  // Distance sorting (from Cordon or a custom destination) is useful for any
  // category, so the panel itself is always shown; only the "difficulty"
  // option is trail-specific and hides otherwise.
  panel.hidden = false;
  const trailActive = store.filters.sources.has('trail');
  difficultySeg.hidden = !trailActive;
  if (!trailActive && store.trailSort.mode === 'difficulty') {
    store.setTrailSort({ mode: 'drive' });
  }
}

function syncUI() {
  const { mode, destination } = store.trailSort;
  segEl.querySelectorAll('.seg-btn').forEach((btn) => btn.classList.toggle('is-active', btn.dataset.mode === mode));
  destPicker.hidden = mode !== 'destination';
  destCurrent.hidden = !destination;
  if (destination) destCurrentLabel.textContent = destination.label;
}

function renderResults(data) {
  if (!data || data.length === 0) {
    resultsEl.hidden = true;
    resultsEl.innerHTML = '';
    return;
  }
  resultsEl.innerHTML = data
    .map((r, i) => `<div class="destination-result-item" data-idx="${i}">${r.display_name}</div>`)
    .join('');
  resultsEl.hidden = false;
  resultsEl.querySelectorAll('.destination-result-item').forEach((el, i) => {
    el.addEventListener('click', () => {
      const r = data[i];
      const label = r.display_name.split(',').slice(0, 2).join(',');
      store.emit('destination-picked', { lat: Number(r.lat), lng: Number(r.lon), label });
      searchInput.value = '';
      resultsEl.hidden = true;
      resultsEl.innerHTML = '';
    });
  });
}

const doSearch = debounce(async (q) => {
  if (!q || q.trim().length < 2) {
    resultsEl.hidden = true;
    resultsEl.innerHTML = '';
    return;
  }
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(
      q
    )}&limit=5&viewbox=5.5,46.3,7.6,45.4&bounded=0`;
    const res = await fetch(url);
    const data = await res.json();
    renderResults(data);
  } catch {
    resultsEl.hidden = true;
    resultsEl.innerHTML = '';
  }
}, 450);

export function initTrailSort() {
  updatePanelVisibility();
  syncUI();

  store.on('filters', updatePanelVisibility);
  store.on('trail-sort', syncUI);
  store.on('destination-picked', ({ lat, lng, label }) => {
    store.setTrailSort({ destination: { lat, lng, label }, mode: 'destination' });
  });

  segEl.querySelectorAll('.seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => store.setTrailSort({ mode: btn.dataset.mode }));
  });

  pickBtn.addEventListener('click', () => store.emit('arm-destination-pick'));
  searchInput.addEventListener('input', (e) => doSearch(e.target.value));

  clearBtn.addEventListener('click', () => {
    const fallbackMode = store.trailSort.mode === 'destination' ? 'drive' : store.trailSort.mode;
    store.setTrailSort({ destination: null, mode: fallbackMode });
    store.emit('destination-cleared');
  });
}
