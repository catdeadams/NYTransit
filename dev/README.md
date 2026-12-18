# dev/: local tools (not deployed)

| Path | What it is |
|---|---|
| `server.mjs` | Serves the app from the repo root on http://localhost:8800. `/api/*` runs the real handlers with `fetch` mocked to return fake GTFS-realtime, Bus Time and alerts data. `NOKEY=1 npm start` makes the bus API act as if the key is missing. Map tiles aren't proxied, so the map shows the offline land outline. |
| `tests/smoke.py` | Playwright end-to-end checks: map pins, category filter, bridges, Eat & See filters, neighborhoods, the place sheet, Statue and bridge routing, the airport plan, page errors. |
| `data/build_hoods.py` | Rebuilds `hoods.js` from the Pediacities neighborhood GeoJSON, which it downloads from GitHub. hoods.js may have been hand-edited since, so diff before overwriting. |
| `data/build_data.py`, `data/build_final.py` | Rebuild `transit.json` for the trip dates. Rarely needed. Steps: `npm pack mta-gtfs-static`, extract it, unzip `package/gtfs_json.zip` into `dev/data/gtfs_json/`, then run `build_data.py` (which writes `transit_data.json`) and `build_final.py` (which writes `transit.json`; copy it to the repo root). `DATES` at the top of `build_data.py` sets the service days. |

```
cd dev && npm install && npm start
python dev/tests/smoke.py        # in another terminal; CHROME=/path/to/chrome to use an installed browser
```

On Windows, `python` may be the Microsoft Store shortcut; use `py` instead. `functions/`, `lib/` and `src/` each have a one-line `package.json` (`"type": "module"`) so the mock server can import the Worker code on any Node version; Cloudflare ignores them.
