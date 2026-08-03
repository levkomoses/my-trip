export function debounce(fn, ms = 200) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
}

function normalize(str) {
  return (str || '').toString().toLowerCase().trim();
}

export function matchesFilters(item, filters, isFavorite) {
  if (!filters.sources.has(item.source)) return false;
  if (filters.categories.size > 0 && !filters.categories.has(item.category)) return false;
  if (filters.favoritesOnly && !isFavorite(item.id)) return false;

  if (filters.maxDrive != null) {
    if (item.drive_min == null || item.drive_min > filters.maxDrive) return false;
  }

  if (item.source === 'trail' && filters.difficulty.size > 0) {
    if (!filters.difficulty.has(item.meta.difficulty)) return false;
  }

  if (filters.search) {
    const raw = filters.search.trim();
    if (/^\d+$/.test(raw)) {
      // A pure number searches by the card's own # badge, not free text —
      // e.g. typing "1" matches #1, #10, #101, anything containing "1".
      if (!String(item.number).includes(raw)) return false;
    } else {
      const q = normalize(raw);
      const haystack = normalize(
        [item.name, item.desc, item.category, item.meta?.type].filter(Boolean).join(' ')
      );
      if (!haystack.includes(q)) return false;
    }
  }

  return true;
}

export function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

const DIFFICULTY_RANK = { Easy: 0, Moderate: 1, Hard: 2 };

// Distance from "the destination" — the custom point if one is set (map-click
// or place search), otherwise Cordon itself (falls back to drive_min, the
// real driving-time proxy, rather than straight-line to Cordon's coordinates).
function destinationDistance(item, trailSort) {
  if (trailSort.destination) {
    const { lat, lng } = trailSort.destination;
    return item.geocoded ? haversineKm(lat, lng, item.lat, item.lng) : Infinity;
  }
  return item.drive_min ?? Infinity;
}

export function sortByTrailMode(items, trailSort) {
  if (trailSort.mode === 'difficulty') {
    return [...items].sort((a, b) => {
      const ra = a.source === 'trail' ? DIFFICULTY_RANK[a.meta.difficulty] ?? 3 : 4;
      const rb = b.source === 'trail' ? DIFFICULTY_RANK[b.meta.difficulty] ?? 3 : 4;
      if (ra !== rb) return ra - rb;
      return destinationDistance(a, trailSort) - destinationDistance(b, trailSort);
    });
  }
  if (trailSort.mode === 'destination' || trailSort.mode === 'drive') {
    return [...items].sort((a, b) => destinationDistance(a, trailSort) - destinationDistance(b, trailSort));
  }
  return items;
}

export function driveTimeLabel(min) {
  if (min == null) return 'לא ידוע';
  return `${min} דק' נסיעה`;
}

export function googleMapsNavUrl(lat, lng) {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving`;
}

export function googleMapsSearchUrl(name) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name + ', Haute-Savoie, France')}`;
}

export function googleSearchUrl(name) {
  return `https://www.google.com/search?q=${encodeURIComponent(name + ' Haute-Savoie France')}`;
}

export function websiteLink(item) {
  if (item.website) {
    return { url: item.website, official: true, label: 'אתר רשמי' };
  }
  return { url: googleSearchUrl(item.name), official: false, label: 'חיפוש בגוגל (לא רשמי)' };
}

// Verified = real driving directions to confirmed coordinates.
// Unverified = best-effort name search in Google Maps — no confirmed location behind it.
export function navLink(item) {
  if (item.geocoded) {
    return { url: googleMapsNavUrl(item.lat, item.lng), verified: true, label: 'ניווט' };
  }
  return { url: googleMapsSearchUrl(item.name), verified: false, label: 'ניווט לא מאומת' };
}
