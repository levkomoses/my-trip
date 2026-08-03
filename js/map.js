import { store } from './state.js';
import { matchesFilters } from './utils.js';
import { categoryIconSvg, categoryMeta } from './categories.js';
import { openDetailSheet } from './render.js';

const CORDON = [45.918, 6.6075];
const canHover = window.matchMedia('(hover: hover)').matches;

const flagIconSvg =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 21V4"/><path d="M6 5c3-1.5 5 1.5 8 0l1 6c-3 1.5-5-1.5-8 0"/></svg>';

let map;
let clusterGroup;
let homeMarker = null;
const markerByItemId = new Map();
let countEl;
let highlightedId = null;
let highlightTimer = null;
let destinationPickArmed = false;
let destinationMarker = null;

function makeDivIcon(item, highlighted = false) {
  const meta = categoryMeta(item.category);
  const favClass = store.isFavorite(item.id) ? 'is-fav' : '';
  const hiClass = highlighted ? 'is-highlighted' : '';
  const homeClass = item.category === 'home' ? 'is-home' : '';
  return L.divIcon({
    className: '',
    html: `<div class="cordon-marker ${favClass} ${hiClass} ${homeClass}" style="background:${meta.color}">${categoryIconSvg(item.category)}<span class="marker-number-badge">${item.number}</span></div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 30],
    popupAnchor: [0, -28],
  });
}

function clusterIconFn(cluster) {
  const count = cluster.getChildCount();
  const size = count < 10 ? 34 : count < 30 ? 40 : 48;
  // "+" prefix makes it unambiguous this is a count of grouped places, not a
  // specific place's number badge (those look similar otherwise — both small
  // dark circles with a number — and the two get confused on the live map).
  return L.divIcon({
    html: `<div class="marker-cluster-cordon" style="width:${size}px;height:${size}px;font-size:${count < 10 ? 12 : 13}px">+${count}</div>`,
    className: '',
    iconSize: [size, size],
  });
}

export function initMap() {
  map = L.map('map', { zoomControl: false, attributionControl: true }).setView(CORDON, 11);
  L.control.zoom({ position: 'bottomleft' }).addTo(map);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 18,
    attribution: '&copy; OpenStreetMap contributors',
  }).addTo(map);

  clusterGroup = L.markerClusterGroup({
    iconCreateFunction: clusterIconFn,
    maxClusterRadius: 42,
    spiderfyOnMaxZoom: true,
    showCoverageOnHover: false,
  });
  map.addLayer(clusterGroup);

  countEl = document.getElementById('map-count');

  store.on('items', renderMarkers);
  store.on('filters', renderMarkers);
  store.on('favorites', refreshFavoriteMarkers);
  store.on('item-hover', (id) => highlightMarker(id, true));
  store.on('item-unhover', (id) => highlightMarker(id, false));
  store.on('item-focus', (item) => highlightAndCenter(item));

  store.on('arm-destination-pick', () => {
    destinationPickArmed = true;
    map.getContainer().classList.add('destination-pick-armed');
  });
  map.on('click', (e) => {
    if (!destinationPickArmed) return;
    destinationPickArmed = false;
    map.getContainer().classList.remove('destination-pick-armed');
    placeDestinationMarker(e.latlng.lat, e.latlng.lng);
    store.emit('destination-picked', { lat: e.latlng.lat, lng: e.latlng.lng, label: 'נקודה שנבחרה במפה' });
  });
  store.on('destination-picked', ({ lat, lng }) => placeDestinationMarker(lat, lng));
  store.on('destination-cleared', () => {
    if (destinationMarker) {
      map.removeLayer(destinationMarker);
      destinationMarker = null;
    }
  });

  // Leaflet needs a size recalculation once its container becomes visible
  // (tab switch, or crossing the wide-screen split-view breakpoint).
  store.on('layout-changed', () => {
    if (document.getElementById('view-map').classList.contains('is-active')) {
      setTimeout(() => map.invalidateSize(), 60);
    }
  });
}

function hoverCardHtml(item) {
  const meta = categoryMeta(item.category);
  return `
    <div class="map-hover-card">
      <div class="map-hover-header">
        <span class="map-hover-icon" style="background:${meta.color}">${categoryIconSvg(item.category)}</span>
        <span class="map-hover-title">${item.name}</span>
      </div>
      ${item.desc ? `<p class="map-hover-desc">${item.desc}</p>` : ''}
    </div>
  `;
}

function renderMarkers() {
  clusterGroup.clearLayers();
  markerByItemId.clear();
  if (homeMarker) {
    map.removeLayer(homeMarker);
    homeMarker = null;
  }

  const filtered = store.items.filter((it) => matchesFilters(it, store.filters, (id) => store.isFavoriteOrShared(id)));
  const geocoded = filtered.filter((it) => it.geocoded);
  const missing = filtered.length - geocoded.length;

  const openFullDetail = (item) => {
    openDetailSheet(item);
    store.emit('marker-focus', item);
  };

  geocoded.forEach((item) => {
    const marker = L.marker([item.lat, item.lng], { icon: makeDivIcon(item) });

    if (canHover) {
      // Real mouse: hover shows the preview, click goes straight to full detail.
      marker.on('click', () => openFullDetail(item));
      marker.bindTooltip(hoverCardHtml(item), {
        direction: 'top',
        offset: [0, -30],
        className: 'map-hover-tooltip',
        opacity: 1,
      });
    } else {
      // Touch: first tap shows the same preview as a tappable popup; tapping
      // the preview itself opens the full detail sheet (two-step, so a tap
      // meant to just glance at the map doesn't always jump into a full sheet).
      marker.bindPopup(hoverCardHtml(item) + '<div class="map-hover-tap-hint">הקישו שוב לפרטים מלאים</div>', {
        closeButton: true,
        className: 'map-hover-tooltip map-tap-popup',
        maxWidth: 240,
        autoPan: true,
      });
      let outsideCloseHandler = null;
      marker.on('popupopen', (e) => {
        const popupEl = e.popup.getElement();
        popupEl?.querySelector('.map-hover-card')?.addEventListener('click', () => {
          marker.closePopup();
          openFullDetail(item);
        });
        // Leaflet already closes the popup on a tap on the map itself
        // (closePopupOnClick, on by default); this covers a tap anywhere
        // ELSE on the screen too — header, chips, tab bar, etc.
        outsideCloseHandler = (ev) => {
          if (!popupEl?.contains(ev.target)) marker.closePopup();
        };
        document.addEventListener('touchstart', outsideCloseHandler, { passive: true });
        document.addEventListener('mousedown', outsideCloseHandler);
      });
      marker.on('popupclose', () => {
        if (outsideCloseHandler) {
          document.removeEventListener('touchstart', outsideCloseHandler);
          document.removeEventListener('mousedown', outsideCloseHandler);
          outsideCloseHandler = null;
        }
      });
    }

    if (item.category === 'home') {
      // Never let the home base disappear into a cluster bubble — it's a
      // fixed, always-relevant reference point, so it renders straight on
      // the map at every zoom level instead of joining the cluster group.
      marker.setZIndexOffset(1000);
      marker.addTo(map);
      homeMarker = marker;
    } else {
      clusterGroup.addLayer(marker);
    }
    markerByItemId.set(item.id, marker);
  });

  if (countEl) {
    countEl.textContent = missing > 0
      ? `${geocoded.length} מקומות על המפה · ${missing} ללא מיקום מדויק (ראו ברשימה)`
      : `${geocoded.length} מקומות על המפה`;
  }

  // A text/number search narrows results but the map view itself never moved,
  // so a match outside the current viewport looked like "nothing happened".
  // Pan/zoom to fit whatever's left whenever a search is active.
  if (store.filters.search && geocoded.length > 0) {
    const bounds = L.latLngBounds(geocoded.map((it) => [it.lat, it.lng]));
    map.fitBounds(bounds, { padding: [40, 40], maxZoom: 15 });
  }
}

function refreshFavoriteMarkers() {
  markerByItemId.forEach((marker, id) => {
    const item = store.itemById(id);
    if (item) marker.setIcon(makeDivIcon(item, id === highlightedId));
  });
}

function placeDestinationMarker(lat, lng) {
  if (destinationMarker) map.removeLayer(destinationMarker);
  destinationMarker = L.marker([lat, lng], {
    icon: L.divIcon({
      className: '',
      html: `<div class="cordon-marker is-destination">${flagIconSvg}</div>`,
      iconSize: [38, 38],
      iconAnchor: [19, 34],
    }),
    zIndexOffset: 900,
  })
    .addTo(map)
    .bindTooltip('יעד למיון מרחק', { direction: 'top' });
}

export function highlightMarker(itemId, on) {
  const marker = markerByItemId.get(itemId);
  const item = store.itemById(itemId);
  if (!marker || !item) return;
  marker.setIcon(makeDivIcon(item, on));
}

export function highlightAndCenter(item) {
  if (!item.geocoded) return;
  const marker = markerByItemId.get(item.id);
  if (!marker) return;
  if (highlightedId && highlightedId !== item.id) highlightMarker(highlightedId, false);
  clearTimeout(highlightTimer);

  const applyHighlight = () => {
    highlightMarker(item.id, true);
    highlightedId = item.id;
    highlightTimer = setTimeout(() => {
      highlightMarker(item.id, false);
      if (highlightedId === item.id) highlightedId = null;
    }, 2500);
  };

  if (marker === homeMarker) {
    // Never clustered, so it's already rendered — just pan to it.
    map.panTo(marker.getLatLng());
    applyHighlight();
    return;
  }

  // Marker may be collapsed inside a cluster bubble at the current zoom —
  // zoomToShowLayer expands/pans until it's actually rendered, then we highlight it.
  clusterGroup.zoomToShowLayer(marker, applyHighlight);
}
