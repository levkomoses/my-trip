// Category taxonomy: Hebrew label, color, and a small stroke-based SVG icon
// for every category across the 4 datasets. Colors are grouped by "family"
// (water / green-nature / thrill / heritage / shopping / neutral) so the
// palette reads as one coherent alpine system even with ~27 categories.

const ICONS = {
  lake: '<path d="M3 15c2-1.5 4-1.5 6 0s4 1.5 6 0 4-1.5 6 0"/><path d="M3 19c2-1.5 4-1.5 6 0s4 1.5 6 0 4-1.5 6 0"/><circle cx="17" cy="6" r="2.3"/>',
  waterfall: '<path d="M5 4h14"/><path d="M8 4v6M12 4v9M16 4v6"/><path d="M6 19c1-1 2-1 3 0s2 1 3 0 2-1 3 0 2 1 3 0"/>',
  summit: '<path d="M3 19 9 8l3 5 2-3 7 9Z"/><path d="M9 8 7.2 11h3.6Z" fill="currentColor" stroke="none"/>',
  refuge: '<path d="M4 20V11L12 4l8 7v9Z"/><path d="M10 20v-6h4v6"/>',
  village: '<path d="M3 20v-7l4-3 4 3v7Z"/><path d="M11 20v-9l5-4 5 4v9Z"/><path d="M9 20v-4h2v4M15 20v-4h2v4"/>',
  pasture: '<path d="M4 20c0-4 2-6 2-6s2 2 2 6"/><path d="M10 20c0-5 2.5-8 2.5-8s2.5 3 2.5 8"/><path d="M16 20c0-4 2-6 2-6s2 2 2 6"/>',
  trail: '<circle cx="14" cy="4.8" r="1.8"/><path d="M14 7.2 11 12l1.3 2-1 5"/><path d="M14 7.2l3 1.8-1 4 3 3"/><path d="M11 12l-3.2 1.4"/><path d="M12.3 14 8.6 16"/>',
  luge: '<path d="M4 5h6l-4 4.5h6l-4 4.5h6l-4 4.5h5"/><path d="M17 14.5l3 2.5-3 2.5"/>',
  waterpark: '<path d="M4 20c2-6 8-10 12-10"/><path d="M16 10c2 0 3.2 1.6 3.2 3.6S18 17.2 15.3 17.2"/><path d="M4 20c2-1.5 4-1.5 6 0s4 1.5 6 0"/>',
  pool: '<path d="M3 16c2-1.5 4-1.5 6 0s4 1.5 6 0 4-1.5 6 0"/><path d="M3 20c2-1.5 4-1.5 6 0s4 1.5 6 0 4-1.5 6 0"/><path d="M18 4v8M20 4v8M18 6h2M18 9h2"/>',
  ropes: '<circle cx="12" cy="7" r="3"/><path d="M9.5 9.5 5 19M14.5 9.5 19 19"/><path d="M7 19h10"/>',
  karting: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="1.6"/><path d="M12 5v3M12 16v3M5 12h3M16 12h3"/>',
  animals: '<circle cx="12" cy="15" r="3.2"/><circle cx="7" cy="9" r="1.6"/><circle cx="11" cy="6.5" r="1.6"/><circle cx="15" cy="6.5" r="1.6"/><circle cx="17.5" cy="9.5" r="1.6"/>',
  culture: '<path d="M4 20h16M5 20v-8M9 20v-8M15 20v-8M19 20v-8M3 12l9-6 9 6"/>',
  nature: '<path d="M6 18C6 9 14 5 19 5c0 8-4 13-13 13Z"/><path d="M6 18c2-4 5-7 9-9"/>',
  cablecar: '<path d="M2 8 22 4"/><path d="M8 8v-1M16 6.3v-1"/><path d="M6 8h6l1 6H7Z"/><path d="M9 14v2"/>',
  spa: '<path d="M12 3c3 4 6 7.5 6 11a6 6 0 1 1-12 0c0-3.5 3-7 6-11Z"/>',
  paragliding: '<path d="M3 8c3-3 15-3 18 0"/><path d="M5 8l3 6M19 8l-3 6M8 14h8"/><circle cx="12" cy="17" r="1.6"/>',
  watersport: '<path d="M4 20 20 4"/><path d="M6 6l2 2M16 16l2 2"/><ellipse cx="12" cy="12" rx="10" ry="3" transform="rotate(-45 12 12)"/>',
  scooter: '<circle cx="6" cy="19" r="1.8"/><circle cx="18" cy="19" r="1.8"/><path d="M6 19h9l3-10h2"/><path d="M15 9V4h3"/>',
  amusement: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="1.5"/><path d="M12 4v16M4 12h16M6.3 6.3l11.4 11.4M17.7 6.3 6.3 17.7"/><circle cx="12" cy="4" r="1.1" fill="currentColor" stroke="none"/><circle cx="12" cy="20" r="1.1" fill="currentColor" stroke="none"/><circle cx="4" cy="12" r="1.1" fill="currentColor" stroke="none"/><circle cx="20" cy="12" r="1.1" fill="currentColor" stroke="none"/>',
  other: '<circle cx="12" cy="12" r="9"/><path d="M9.3 9.2a2.7 2.7 0 1 1 4 2.4c-1.1.6-1.3 1.2-1.3 2.4"/><circle cx="12" cy="17.3" r="1" fill="currentColor" stroke="none"/>',
  home: '<path d="M4 11 12 4l8 7"/><path d="M6 10v9h12v-9"/><path d="M10 19v-5h4v5"/>',
  viewpoint: '<circle cx="8" cy="15" r="3.2"/><circle cx="16" cy="15" r="3.2"/><path d="M10.8 13.5h2.4M9 12l1-6h4l1 6"/>',
  canyon: '<path d="M2 20 8 6l4 8 4-8 6 14"/>',
  supermarket: '<circle cx="9" cy="20" r="1.3"/><circle cx="17" cy="20" r="1.3"/><path d="M3 4h2l2.2 11h10.6L20 8H6.4"/>',
  bakery: '<path d="M4 12c0-4 3-7 8-7s8 3 8 7-3 6-8 6-8-2-8-6Z"/><path d="M8 10c1-1 2-1.5 4-1.5s3 .5 4 1.5"/>',
  mall: '<path d="M6 8h12l1.2 12H4.8Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
};

export const CATEGORIES = {
  // water family
  lake: { label: 'אגם', color: '#2E6E8E' },
  waterfall: { label: 'מפל מים', color: '#3E8FB0' },
  pool: { label: 'בריכה', color: '#4FB3D9' },
  waterpark: { label: 'פארק מים', color: '#2FA0C7' },
  watersport: { label: 'ספורט מים', color: '#1F7A7A' },
  // green / nature family
  trail: { label: 'שביל הליכה', color: '#5E8C3E' },
  nature: { label: 'טבע', color: '#4F7942' },
  pasture: { label: 'מרעה אלפיני', color: '#7A9B57' },
  summit: { label: 'פסגה', color: '#6B7A6E' },
  refuge: { label: 'מקלט הררי', color: '#6E4B2A' },
  animals: { label: 'חיות / ספארי', color: '#8C6A3A' },
  ropes: { label: 'פארק חבלים', color: '#7A6A3E' },
  // thrill family
  luge: { label: 'מגלשת הרים', color: '#C1502E' },
  karting: { label: 'קארטינג', color: '#D2492E' },
  scooter: { label: 'קורקינט הררי', color: '#E08E2B' },
  paragliding: { label: 'מצנח רחיפה', color: '#5B9BC7' },
  amusement: { label: 'פארק שעשועים', color: '#D9A438' },
  // heritage / village family
  village: { label: 'כפר', color: '#B8862E' },
  culture: { label: 'תרבות ומורשת', color: '#9C7A3C' },
  viewpoint: { label: 'נקודת תצפית', color: '#C97B3D' },
  canyon: { label: 'ערוץ (קניון טבעי)', color: '#A85D3A' },
  // mechanical / wellness
  cablecar: { label: 'רכבל', color: '#5C6B73' },
  spa: { label: 'ספא ומרפאות', color: '#B98CAE' },
  // shopping family
  supermarket: { label: 'סופרמרקט', color: '#C1502E' },
  bakery: { label: 'מאפייה', color: '#B8722E' },
  mall: { label: 'קניון (מרכז קניות)', color: '#A8562E' },
  // fallback
  other: { label: 'אחר', color: '#8D8B85' },
  // personal base — visually set apart from every other category
  home: { label: 'הבית שלנו', color: '#D64550' },
};

export function categoryMeta(key) {
  return CATEGORIES[key] || CATEGORIES.other;
}

export function categoryIconSvg(key, extraAttrs = '') {
  const inner = ICONS[key] || ICONS.other;
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" ${extraAttrs}>${inner}</svg>`;
}

export const SOURCE_META = {
  trail: { label: 'מסלולי הליכה', icon: 'trail', color: '#5E8C3E' },
  attraction: { label: 'אטרקציות', icon: 'amusement', color: '#C1502E' },
  viewpoint: { label: 'נקודות תצפית', icon: 'viewpoint', color: '#C97B3D' },
  shopping: { label: 'קניות', icon: 'supermarket', color: '#A8562E' },
};
