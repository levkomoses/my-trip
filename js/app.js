import { store } from './state.js';
import { loadAllItems } from './data.js';
import { initFilters } from './filters-ui.js';
import { initMap } from './map.js';
import { initList } from './list.js';
import { initFavorites } from './favorites.js';
import { initItinerary } from './itinerary.js';
import { initRenderSync } from './render.js';
import { initTrailSort } from './trail-sort.js';
import { loadSharedState } from './shared-picks.js';
import { initAdminSession } from './admin-session.js';
import { googleMapsNavUrl } from './utils.js';

const splitQuery = window.matchMedia('(min-width: 860px)');

function applyViewVisibility(tab = store.activeTab) {
  const isWide = splitQuery.matches;
  const showMap = tab === 'map' || (isWide && tab === 'list');
  const showList = tab === 'list' || (isWide && tab === 'map');
  document.getElementById('view-map').classList.toggle('is-active', showMap);
  document.getElementById('view-list').classList.toggle('is-active', showList);
  document.getElementById('view-favorites').classList.toggle('is-active', tab === 'favorites');
  document.getElementById('view-itinerary').classList.toggle('is-active', tab === 'itinerary');

  const splitNow = isWide && (tab === 'map' || tab === 'list');
  document.querySelector('.view-container').classList.toggle('is-split', splitNow);

  document.querySelectorAll('.tab-btn').forEach((b) => {
    const isMapOrList = b.dataset.tab === 'map' || b.dataset.tab === 'list';
    b.classList.toggle('is-active', isWide && isMapOrList ? tab === 'map' || tab === 'list' : b.dataset.tab === tab);
  });

  document.getElementById('view-toggle-fab').hidden = tab !== 'list' && tab !== 'favorites';

  store.emit('layout-changed');
}

function initViewToggle() {
  const fab = document.getElementById('view-toggle-fab');
  const label = fab.querySelector('[data-view-toggle-label]');
  const sync = () => {
    const isTable = store.viewMode === 'table';
    fab.classList.toggle('is-table', isTable);
    label.textContent = isTable ? 'כרטיסים' : 'טבלה';
  };
  fab.addEventListener('click', () => {
    store.setViewMode(store.viewMode === 'table' ? 'cards' : 'table');
  });
  store.on('view-mode', sync);
  sync();
}

function initTabs() {
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      store.setActiveTab(btn.dataset.tab);
    });
  });
  store.on('tab', (tab) => applyViewVisibility(tab));
  splitQuery.addEventListener('change', () => applyViewVisibility());
  window.addEventListener('resize', () => applyViewVisibility());
  // Belt-and-suspenders: some viewport-override paths (devtools/testing tools)
  // don't reliably dispatch matchMedia 'change' or window 'resize' events even
  // though layout genuinely changes — ResizeObserver reacts to the real box size.
  new ResizeObserver(() => applyViewVisibility()).observe(document.body);
  // Final safety net: a cheap periodic check in case none of the above fired
  // for a given viewport-override mechanism.
  let lastWide = splitQuery.matches;
  setInterval(() => {
    if (splitQuery.matches !== lastWide) {
      lastWide = splitQuery.matches;
      applyViewVisibility();
    }
  }, 1000);
}

async function boot() {
  initTabs();
  applyViewVisibility();
  initFilters();
  initMap();
  initList();
  initFavorites();
  initItinerary();
  initRenderSync();
  initTrailSort();
  initViewToggle();
  initAdminSession();

  try {
    const items = await loadAllItems();
    store.setItems(items);
    loadSharedState().then((state) => store.setSharedState(state));

    const homeItem = items.find((it) => it.category === 'home' && it.geocoded);
    if (homeItem) {
      const homeBtn = document.getElementById('home-nav-btn');
      homeBtn.href = googleMapsNavUrl(homeItem.lat, homeItem.lng);
      homeBtn.hidden = false;
    }
  } catch (err) {
    console.error(err);
    const main = document.querySelector('.view-container');
    const notice = document.createElement('div');
    notice.style.cssText = 'position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:24px;text-align:center;color:#a43f22;font-weight:600;';
    notice.textContent = 'שגיאה בטעינת הנתונים. ודאו שהאתר מוגש דרך שרת (לא נפתח כקובץ מקומי) ונסו לרענן.';
    main.appendChild(notice);
  }
}

boot();
