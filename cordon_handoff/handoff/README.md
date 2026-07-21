# Cordon (Haute-Savoie) Area Guide — Handoff Package

## Project context

This is a personal travel-planning project for a base in **Cordon, Haute-Savoie**
(a village near Sallanches/Chamonix, France; coords ~45.918, 6.6075). Over several
conversations we built four datasets, each starting from a Hebrew-language PDF the
user uploaded, parsed into structured data, geocoded via Google Places, exported to
a right-to-left (RTL) Excel file, and rendered on a custom Leaflet/OpenStreetMap HTML
map with category-specific SVG icons.

All text content (names, descriptions) is a mix of Hebrew and French. The interface
language for all deliverables (Excel headers, map UI) is **Hebrew, RTL**.

## Folder contents

```
data/                  Final structured JSON for each dataset (see schemas below)
  trails.json          94 hiking trails
  attractions.json     123 paid attractions/activities near Cordon (luge, cable cars, water parks, etc.)
  viewpoints.json       43 viewpoints / points of interest (belvédères, castles, lakes, gorges)
  shopping.json        141 supermarkets/bakeries/malls — ONLY 56 have coordinates (see "Pending work")
maps_reference/        The 4 working HTML map files (Leaflet, OpenStreetMap tiles, RTL Hebrew UI)
excel_outputs/         The 4 finished .xlsx deliverables already given to the user
```

## Common data pipeline (how every dataset was built)

1. **User uploads a Hebrew PDF** — a table exported from Google Sheets with columns like
   `תיאור | אתר רשמי | עלות | דקות נסיעה | סוג | שם` (description | official site | cost |
   drive minutes | type | name). PDF text extraction badly mangles RTL/LTR mixing: word
   order within a "cell" gets reversed, numbers and URLs get shuffled to odd positions,
   and rows sometimes merge or split across lines.
2. **Reconstruction**: the raw PDF text was manually copied and re-typed into a clean
   one-line-per-entry `.txt` file, fixing the obvious word-order scrambling (French
   names, which read left-to-right, needed their token order reversed back to normal;
   e.g. "Coaster Alpine Luge" → "Luge Alpine Coaster").
3. **Regex parsing** (Python) split each clean line into fields. Typical pattern:
   `^(.*?)\.\s*(\d+)\s+(.*)$` → description, first number (usually drive-minutes),
   remainder. The remainder was further split into: trailing Latin-script run = name;
   URL via `re.findall(r'https?://\S+')`; category/type via keyword matching (see
   taxonomies below); whatever's left = cost text.
4. **Categorization**: a `categorize()` function matched Hebrew keywords in the
   name/type/description to assign a short category code (used later for map icon
   choice). Each dataset has its own taxonomy — see below.
5. **Geocoding**: for each entry, called Google Places (`places_search` tool) with a
   query like `"{name}, Haute-Savoie France"`, biased to lat 45.918 / lng 6.6075,
   radius ~50 km. Took `latitude`, `longitude`, `place_id`, and (for the shopping
   dataset) `weekday_hours`. **Important caveat**: Places search sometimes silently
   returns fewer results than queries sent in a batch of 10 (a no-match result is just
   dropped, not returned as null), which shifts the positional mapping between query
   and result — every batch result was manually sanity-checked against the expected
   place name/commune before being accepted, and mismatches (wrong town, wrong business)
   were discarded rather than force-matched.
6. **Excel export** (openpyxl): `sheet_view.rightToLeft = True`, green header row,
   category-colored row fills, wrapped/right-aligned Hebrew text columns, an "official
   site" column that is a real hyperlink when found (blue, "🔗 אתר רשמי") or a Google
   search fallback when not (orange italic, "🔍 חיפוש (לא רשמי)"), and a navigation
   column with a direct Google Maps driving-directions hyperlink
   (`https://www.google.com/maps/dir/?api=1&destination={lat},{lng}&travelmode=driving`)
   built from the geocoded coordinates.
7. **Map export**: a single self-contained HTML file (Leaflet 1.9.4 from cdnjs,
   OpenStreetMap standard tiles, no API key needed) with:
   - A `DATA` JS array (the same records, JSON-embedded directly in a `<script>` tag)
   - A `CATS` object mapping category code → `{label, color, icon}` (icon = an SVG
     `<path>` `d` attribute, stroke-based, 24×24 viewBox)
   - Markers as Leaflet `divIcon`s: circular colored badge (category color) with the
     category SVG icon in white, plus a small numbered badge matching the Excel row
     number
   - Click popups (cream/brown "callout" style) showing name, description, category
     label, drive time, cost/hours if present, and two buttons: "ניווט" (nav link) and
     "🔗 אתר רשמי" / "🔍 חיפוש" (site link, styled per official/fallback)
   - A compact left-hand sidebar with a category filter (click a legend row to
     show/hide that category) and a live "showing X of Y" counter
   - RTL Hebrew throughout, `dir="rtl"` on `<html>`

If continuing this project, the fastest path is: reuse `maps_reference/*.html` as a
template (swap the `CATS` object and the `DATA` array), and reuse the Excel-building
Python pattern above (openpyxl, RTL, category fills, official/fallback link logic,
nav-link formula).

## Dataset schemas

### `trails.json` (94 records) — hiking trails
```
name          str   trail name, French, correct word order
difficulty    str   "Easy" | "Moderate"
walk_hours    float estimated walking duration
drive_min     int   driving minutes from Cordon
desc_he       str   Hebrew description
lat, lng      float
place_id      str   Google Places ID
category      str   one of: lake, waterfall, summit, refuge, village, pasture, trail
rating        float|null   Google rating (only ~61/94 have one — see ratings.json note below)
rating_count  int|null
extra_cost    str|""       free-text note when a paid extra (cable car, entry fee) applies
```
Sorted by (difficulty, walk_hours). Map icon: ALL categories currently render as the
same "walking person" stick-figure icon (user's explicit request), colored per
category. `trail_map.html` reflects this.

### `attractions.json` (123 records) — paid attractions/activities near Cordon
```
name, desc, drive_min, website (str|""), lat, lng (may be null — see below), place_id, category
```
Categories: `luge, waterpark, pool, lake, ropes, karting, animals, culture, nature,
cablecar, spa, paragliding, watersport, scooter, amusement, other`. 103/123 have
coordinates (place_id null-checked before use). Each category has its own hand-drawn
SVG icon in `attractions_map_cordon.html` (e.g. luge = downhill zigzag arrow, karting
= steering wheel, cablecar = gondola box, animals = bear-ear face, culture = building).

### `viewpoints.json` (43 records) — belvédères, castles, lakes, canyons
```
name, desc, cost (str), walk_min (int, walk time from parking), drive_min, website, lat, lng, place_id, category
```
Categories: `viewpoint, cablecar, village, canyon, lake, culture, waterfall, nature,
other`. 41/43 geocoded. Icons in `viewpoints_map.html`: viewpoint = binoculars, village
= house, canyon = two cliff faces, waterfall = falling water lines, etc.

### `shopping.json` (141 records) — supermarkets, bakeries, malls
```
name, desc, drive_min, type (original Hebrew type string), website, category, lat, lng (null if not geocoded), place_id (null if not), hours (list[str] of Google weekday_hours, [] if unknown)
```
Categories: `supermarket, bakery, mall`. **⚠️ Only 56/141 (40%) are geocoded** — this
was a checkpoint stop, not a finished dataset. The remaining 85 records have full
`name/desc/drive_min/type/website` but `lat/lng/place_id = null` and `hours = []`.
The Excel and map only show the 56 geocoded ones with real data; the Excel still
lists all 141 rows but shows "—" / "לא ידוע" for nav/hours on the ungeocoded ones.

## Pending work / natural next steps for Claude Code
1. **Finish geocoding `shopping.json`** — 85 records still need a Google Places lookup
   (name + ", Haute-Savoie France", biased to 45.918/6.6075, ~50km radius) to fill in
   lat/lng/place_id/hours, then re-render `shopping_map.html` and re-export the Excel
   nav/hours columns for those rows.
2. The four datasets are currently separate deliverables. A natural enhancement would
   be a single combined map/site with a top-level toggle between the four categories
   (trails / attractions / viewpoints / shopping), since they all share the same
   marker/popup/sidebar architecture already.
3. Some geocoded matches are approximate (same brand/chain but possibly a different
   branch, or the nearest same-named landmark) — flagged inline in prior chat
   reasoning but not persisted as a field. If accuracy matters more going forward,
   consider adding a `match_confidence` field per record.
4. No web hosting is set up — the HTML maps are self-contained files (open directly
   in a browser); Excel files are standalone .xlsx.

## Design tokens used across all 4 maps (for consistency if extending)
- Background: `#F6F3EA` (parchment), header bar: `#1B4332` (deep forest green)
- Fonts: Georgia/Times New Roman serif for headings, Segoe UI/Arial sans for body,
  Courier New monospace for numbers/badges (no external font loading — avoids CDN
  issues some environments hit with Google Fonts)
- Category swatches are warm/earthy (`#C1502E` terracotta, `#2E6E8E` lake blue,
  `#5E8C3E` forest green, `#8A5A2E` brown, `#B8862E` gold, `#8D8B85` neutral gray, etc.)
- Tile layer: `https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png` (standard OSM,
  no key required) — switched from OpenTopoMap earlier in the project for a lighter
  look closer to a reference Israeli-trail-map style the user liked

## Note for a from-scratch rebuild (new site, mobile-friendly, new design)

The user's next step is to rebuild this as a **new site in Claude Code** — new visual
design and content presentation, but reusing the data below. Practical notes for that:

- **Treat `data/*.json` as the only reusable asset.** The four schemas above are
  stable and complete; nothing about the old Excel/Leaflet look needs to carry over.
  Every record already has `lat`/`lng` (or null) and a `category` string, which is
  enough to drive any new map library, list view, or filter UI.
- **Merging the four datasets**: they don't share a common schema (field names differ:
  e.g. trails has `walk_hours`+`difficulty`, viewpoints has `walk_min`+`cost`, shopping
  has `hours`+`type`). If a unified "one big map" view is wanted, normalize each into a
  common shape first, e.g. `{id, source: "trail"|"attraction"|"viewpoint"|"shopping",
  name, desc, lat, lng, category, meta: {...dataset-specific fields}}`, keeping the
  original fields nested under `meta` rather than lossily flattening them.
- **Mobile-specific gaps to design for** (the old maps were desktop-first with a fixed
  sidebar): a bottom sheet or collapsible filter drawer instead of a side panel, larger
  tap targets for markers (the old divIcons were sized for mouse pointers), and a list/
  map toggle for small screens rather than assuming both fit on screen at once.
- **RTL**: all text content is Hebrew/French mixed, Hebrew is the UI language — keep
  `dir="rtl"` at the document root and mirror any custom layout (filters, buttons,
  nav) accordingly; this was a recurring detail across every deliverable so far.
- **Known data gaps to surface honestly in the new UI** rather than hide: `shopping.json`
  is only 40% geocoded (see "Pending work" above), and a handful of records across all
  four files have `website: ""`/`null` (no official site found) — the old UI showed a
  labeled Google-search fallback link instead of leaving it blank, which is worth
  keeping as a pattern (never silently omit — mark clearly what's missing and why).

