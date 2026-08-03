// Tiny pub/sub store shared by map.js, list.js, filters-ui.js, favorites.js, itinerary.js.
// No framework — just plain state + listeners, kept intentionally small.
import { saveSharedState } from './shared-picks.js';

const LS_FAVORITES = 'cordon_favorites_v1';
const LS_ITINERARY = 'cordon_itinerary_v1';

function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function saveJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage unavailable — app still works, just won't persist */
  }
}

export const store = {
  items: [], // all normalized items, set once after data load

  filters: {
    sources: new Set(['trail', 'attraction', 'viewpoint', 'shopping']),
    categories: new Set(), // empty = all categories within selected sources
    search: '',
    maxDrive: null, // minutes, null = no cap
    difficulty: new Set(), // trail-only sub-filter
    favoritesOnly: false,
  },

  favorites: new Set(loadJSON(LS_FAVORITES, [])),

  itinerary: loadJSON(LS_ITINERARY, { days: [] }),

  // Admin-curated picks everyone sees. Loaded once after boot (shared-picks.js),
  // and — while an admin session is active in this browser — written directly
  // by the very same star/day-planner UI everyone else uses (see isAdmin below).
  sharedFavorites: new Set(),
  sharedItinerary: { days: [] },

  // True only in the browser that's currently logged in via admin.html's
  // Supabase Auth session (see admin-session.js). While true, the regular
  // favorite star and itinerary day-planner edit the SHARED lists instead of
  // this device's personal ones.
  isAdmin: false,

  setIsAdmin(val) {
    this.isAdmin = val;
    this.emit('admin-session', val);
  },

  setSharedState({ favorites, itinerary }) {
    this.sharedFavorites = new Set(favorites);
    this.sharedItinerary = itinerary;
    this.emit('shared-state', { favorites: this.sharedFavorites, itinerary: this.sharedItinerary });
  },

  isSharedFavorite(id) {
    return this.sharedFavorites.has(id);
  },

  // Union of personal + admin-recommended — used for the "favorites" filter
  // chip and the Favorites tab, so visitors see both kinds together (each
  // still visually distinguished: gold star vs. blue admin-pick badge).
  isFavoriteOrShared(id) {
    return this.favorites.has(id) || this.sharedFavorites.has(id);
  },

  async persistSharedState() {
    try {
      await saveSharedState({ favorites: [...this.sharedFavorites], itinerary: this.sharedItinerary });
    } catch (err) {
      alert('שמירה נכשלה: ' + err.message);
    }
  },

  activeTab: 'map',
  activeItineraryDay: null,

  trailSort: {
    mode: 'drive', // 'drive' | 'destination' | 'difficulty'
    destination: null, // { lat, lng, label }
  },

  setTrailSort(patch) {
    Object.assign(this.trailSort, patch);
    this.emit('trail-sort', this.trailSort);
  },

  _listeners: {},

  on(event, cb) {
    (this._listeners[event] ||= new Set()).add(cb);
    return () => this._listeners[event]?.delete(cb);
  },

  emit(event, payload) {
    this._listeners[event]?.forEach((cb) => cb(payload));
  },

  setItems(items) {
    this.items = items;
    this.emit('items', items);
  },

  viewMode: 'cards', // 'cards' | 'table' — shared by list + favorites views

  setViewMode(mode) {
    this.viewMode = mode;
    this.emit('view-mode', mode);
  },

  updateFilters(patch) {
    Object.assign(this.filters, patch);
    this.emit('filters', this.filters);
  },

  toggleSetMember(setName, key) {
    const s = this.filters[setName];
    if (s.has(key)) s.delete(key);
    else s.add(key);
    this.emit('filters', this.filters);
  },

  resetFilters() {
    this.filters.sources = new Set(['trail', 'attraction', 'viewpoint', 'shopping']);
    this.filters.categories = new Set();
    this.filters.search = '';
    this.filters.maxDrive = null;
    this.filters.difficulty = new Set();
    this.filters.favoritesOnly = false;
    this.emit('filters', this.filters);
  },

  toggleFavorite(id) {
    if (this.isAdmin) {
      if (this.sharedFavorites.has(id)) this.sharedFavorites.delete(id);
      else this.sharedFavorites.add(id);
      this.emit('favorites', this.sharedFavorites);
      this.persistSharedState();
      return;
    }
    if (this.favorites.has(id)) this.favorites.delete(id);
    else this.favorites.add(id);
    saveJSON(LS_FAVORITES, [...this.favorites]);
    this.emit('favorites', this.favorites);
  },

  isFavorite(id) {
    return this.isAdmin ? this.sharedFavorites.has(id) : this.favorites.has(id);
  },

  setActiveTab(tab) {
    this.activeTab = tab;
    this.emit('tab', tab);
  },

  // --- itinerary ---
  // While isAdmin is true, every method below reads/writes sharedItinerary
  // (persisted to Supabase) instead of the personal, localStorage-backed one.
  activeItinerary() {
    return this.isAdmin ? this.sharedItinerary : this.itinerary;
  },

  saveItinerary() {
    if (this.isAdmin) {
      this.emit('itinerary', this.sharedItinerary);
      this.persistSharedState();
      return;
    }
    saveJSON(LS_ITINERARY, this.itinerary);
    this.emit('itinerary', this.itinerary);
  },

  addDay(name) {
    const days = this.activeItinerary().days;
    const day = { id: `day-${Date.now()}`, name: name || `יום ${days.length + 1}`, itemIds: [] };
    days.push(day);
    this.saveItinerary();
    return day;
  },

  removeDay(dayId) {
    const it = this.activeItinerary();
    it.days = it.days.filter((d) => d.id !== dayId);
    if (this.activeItineraryDay === dayId) this.activeItineraryDay = it.days[0]?.id ?? null;
    this.saveItinerary();
  },

  renameDay(dayId, name) {
    const day = this.activeItinerary().days.find((d) => d.id === dayId);
    if (day) {
      day.name = name;
      this.saveItinerary();
    }
  },

  addToDay(dayId, itemId) {
    const day = this.activeItinerary().days.find((d) => d.id === dayId);
    if (day && !day.itemIds.includes(itemId)) {
      day.itemIds.push(itemId);
      this.saveItinerary();
    }
  },

  removeFromDay(dayId, itemId) {
    const day = this.activeItinerary().days.find((d) => d.id === dayId);
    if (day) {
      day.itemIds = day.itemIds.filter((id) => id !== itemId);
      this.saveItinerary();
    }
  },

  reorderInDay(dayId, fromIdx, toIdx) {
    const day = this.activeItinerary().days.find((d) => d.id === dayId);
    if (!day) return;
    const [moved] = day.itemIds.splice(fromIdx, 1);
    day.itemIds.splice(toIdx, 0, moved);
    this.saveItinerary();
  },

  itemById(id) {
    return this.items.find((it) => it.id === id);
  },
};
