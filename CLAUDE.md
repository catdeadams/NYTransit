# NYC trip app (NYTransit): notes for Claude Code

A phone-first PWA for a family trip to New York, **Tue Dec 22 – Sun Dec 27, 2026**. It's used by Cat and her husband, with a toddler who rides in a hiking-carrier backpack (no stroller, no car seat), getting around by subway and bus.

- **Live site:** https://nytransit.catadamsm.workers.dev/
- **Repo:** GitHub `catdeadams/NYTransit`. Cloudflare builds and deploys every push to the main branch automatically, using `npx wrangler deploy`.
- **Trip facts baked into the app:** they land at LaGuardia Dec 22 at 3:47 PM and stay at the hotel at 132 W 47th St Dec 22–24. On Dec 24 family meets them in Manhattan and takes them to Brooklyn (Bed-Stuy/Williamsburg border).
- **Privacy:** the user chose on Dec 18, 2026 to keep the family's Brooklyn address in the repo (`FAMILY` in `app.js`, plus `print.html`), even though the site is public. It powers the 🏠 map pin and the Address card. Add no other personal addresses. "Near family" is a precomputed `fam:true` flag on each place (within 1.2 mi of `FAMILY`).

## Architecture (no build step, no framework)

The app is plain HTML/JS plus a small Cloudflare Worker.

| File | Role |
|---|---|
| `index.html` | App shell and all CSS. Views: `#v-map`, `#v-airport`, `#v-places`, `#v-ride`. Theme uses `data-theme` on `<html>`: light (default), dark or auto. |
| `app.js` | All client logic in one IIFE. `window.nyc.map` exposes the Leaflet map for debugging. |
| `places.js` | `window.PLACES`, the data for the Eat & See list and the map pins. **Edit this to add or change places.** Field docs are at the top of the file. |
| `hoods.js` | `window.HOODS`: 31 neighborhoods (id, name, borough, blurb, rings), shown by the **Areas** button. |
| `transit.json` | Static MTA data built Dec 17, 2026 for Dec 22–27 only: routes, shapes, stations, delta-encoded schedules, borough outlines, the airport plan and transfers. |
| `sw.js` | Service worker. App files are network-first, `/tiles/` cache-first (up to 1,500), `/api/` network-only. **Bump `VERSION` whenever you change an app file.** |
| `src/index.js` | Worker entry. Sends `/api/subway`, `/api/bus` and `/api/alerts` to `functions/api/*.js`; proxies `/tiles/{voyager,dark_all}/z/x/y{@2x}.png` to CARTO with the secret key; everything else comes from static assets. |
| `functions/api/` | Live-data handlers. `subway` reads the MTA GTFS-realtime feeds (no key needed) through a hand-written protobuf decoder in `lib/gtfsrt.js`. `bus` reads MTA Bus Time SIRI and needs `MTA_BUS_KEY`. `alerts` reads the MTA alerts JSON, filtered by `lib/alerts.js`. |
| `wrangler.jsonc` | Worker `nytransit`, with an `ASSETS` binding and `run_worker_first` for `/api/*` and `/tiles/*`. |
| `.assetsignore` | Keeps server code, `dev/`, the README and this file from being served as static files. |
| `print.html` | Printable pocket card, served at `/print`. Assets use clean URLs, so `/print.html` redirects to `/print`, and the service worker caches `print`. |
| `vendor/` | Leaflet 1.9.4, vendored. |
| `dev/` | Mock server, smoke test and data rebuild scripts. Not deployed; see `dev/README.md`. |

**Secrets** are set in the Cloudflare dashboard under Worker → Settings → Variables and Secrets, never in the repo: `MTA_BUS_KEY` (set) and `CARTO_KEY` (set). `MTA_API_KEY` is optional and unused.

## Key features and where they live in `app.js`

- **Map:** subway lines and stations, place pins (emoji in colored circles, one color per category), bridge pins with name labels (layer `L_bridges`, its own **Bridges** toggle, unaffected by the category filter), restrooms, neighborhood outlines (layer `L_hoods`). The outlines sit in their own pane with `pointer-events:none`; a tap inside one is found from the map click with `inPoly`. Stations use `bubblingMouseEvents:false` so tapping a station doesn't also open a neighborhood.
- **Category filter:** `fCat` is shared by the map chip row `#mcats` and the Eat & See chips `#cats`, and saved in localStorage as `fcat`. Eat & See adds area filters (`fArea`: all / hotel / fam / Manhattan / Brooklyn / hoods), a neighborhood filter (`fHood`) and a sort (`fSort`: rated / near / az).
- **Detail sheet** (`openPlace`): looks like a Google Maps card. It shows the Google rating (`g`, `gn`) linked to the place via `gplace()` using `pid`, plus Get there, Website, Call, Google Maps and Apple Maps buttons. `goPt(p)` uses `p.go` when set, so the Statue of Liberty routes to the Battery Park ferry dock and each bridge to its best viewpoint. `flyAbove()` centers the pin above the bottom sheet.
- **Planner** (`plan`, `tripTo`): offline, at most one transfer, walking weighted; it suggests walking if that's within 5 min of the best ride. The "Back to hotel" button uses it.
- **Live data:** station sheets show live times plus a collapsible schedule. The "I'm here" pin bar refreshes every 30 s. The alerts bar watches the trip's main lines plus the pinned station's lines. The airport view gives the Q70 → Roosevelt Av → F/M plan with live Q70 times.

## Categories (`CATS` in app.js)

`french pizza bagels delis sweets icecream eats toys shops sights history bridges wc`

To add a category: add it to `CATS` (name `n`, color `c`, emoji `g`), then use it in `places.js`. Chips and counts update automatically.

## Place fields (`places.js`)

`id cat area name addr hood la lo tag(local|tourist|both) rain fam why kid hours hol g gn web tel pid gq go span ll icon ct`

- `g` and `gn` are the Google rating and review count, checked Dec 17, 2026.
- `gq` overrides the Google search text.
- `go: {la, lo, name}` sets where "Get there" routes.
- `span: true` marks a bridge (drawn with a label); `ll: true` puts its label on the left.
- `icon` overrides the pin emoji (📸 for viewpoints, for example).
- `ct` is for restrooms with a changing table.

Keep `why`, `kid` and `hol` to plain, short, factual text. Holiday hours (Dec 24–25) matter. Don't make up facts or hours; write "Check Dec 24–25" when unsure.

## Testing

```
cd dev && npm install && npm start                     # mock server on :8800 with fake live data
pip install playwright && python -m playwright install chromium
python dev/tests/smoke.py                              # 14 end-to-end checks, screenshots in dev/tests/out/
```

Quick checks: `node --check app.js`, and to load the data, `node -e "global.window={};require('./places.js');require('./hoods.js');console.log(PLACES.length, HOODS.length)"`. Check the Worker config with `npx wrangler deploy --dry-run`.

## Gotchas learned the hard way

- Changes to static files only reach phones after `sw.js` `VERSION` is bumped.
- Don't link `print.html`; use `print` (clean URLs, see above).
- CARTO tiles need the key and always go through `/tiles/` on the Worker, never a direct link.
- Station merging in `transit.json` only merges stops with the same name, under 400 m apart and connected by GTFS transfers. Each id keeps its own coordinates (`c[]`) for walking times.
- F/M swap: on weekdays 6 AM–9:30 PM the F runs via 53 St; both F and M stop at 47–50 Sts–Rockefeller Ctr, the hotel's station.
- Fares: $3, tap OMNY, $35 weekly cap; kids under 44" ride free; the Q70 bus is free.
- The user wants concise explanations and wants Claude to ask clarifying questions rather than assume.

## Status (Dec 18, 2026)

The app is complete: 185 places (incl. 16 delis, 12 restrooms and 18 bridge entries), 31 neighborhoods, live data working on the live site, offline support tested. Ideas raised but not built: none pending.
