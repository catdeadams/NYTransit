# NYC trip guide

A phone-first web app for the trip: live subway and Q70 bus times, an "I'm here" stop view,
a "Back to hotel" planner that works offline, service alerts, the LaGuardia → hotel plan,
places to eat and see (with rainy-day picks and restrooms), and an address card for taxis.

It's a static site plus three tiny Cloudflare Pages Functions that fetch live MTA data.
No build step, no frameworks, nothing to install.

```
index.html          app shell and styles
app.js              everything the app does
places.js           the places list: edit this to add or change spots
transit.json        MTA schedules, stations, line shapes (built Dec 17, 2026)
sw.js               offline support (saves the app and map areas you view)
print.html          printable pocket card
functions/api/      live data: subway.js, bus.js, alerts.js
lib/                small helpers used by the functions
vendor/             Leaflet map library
```

## Setup (about 15 minutes, all free)

### 1. Put it on GitHub
1. Create a new repository, e.g. `nyc-trip`. Private is fine.
2. Upload everything in this folder to the repo root (drag the files in on github.com, or `git push`).
   Keep the folder structure (`functions/api/…`, `lib/…`, `vendor/…`, `icons/…`).

### 2. Connect it to Cloudflare Pages
1. Log in at dash.cloudflare.com → **Workers & Pages** → **Create** → **Pages** tab → **Connect to Git**.
2. Pick the `nyc-trip` repo.
3. Build settings: **Framework preset: None**, **Build command: (leave empty)**, **Build output directory: `/`** (or leave empty).
4. **Save and Deploy.** In about a minute you get a URL like `https://nyc-trip.pages.dev`.

Every push to GitHub redeploys automatically.

### 3. Get the free MTA Bus Time key (for live Q70 times)
1. Go to https://bustime.mta.info/developers and follow **request an API Key** (form at https://register.developer.obanyc.com).
2. The key arrives by email, usually within half an hour.
3. In Cloudflare: your Pages project → **Settings** → **Variables and Secrets** → **Add** →
   Type **Secret**, Name `MTA_BUS_KEY`, Value = your key. Add it for **Production**.
4. **Deployments** → latest deployment → **⋯** → **Retry deployment** (secrets apply on the next deploy).

Subway times and alerts need no key. Without the bus key, everything works except live bus times
(the app falls back to the bus schedule).

Optional: if the MTA ever starts requiring a key for subway feeds, add it the same way as `MTA_API_KEY`.

### 4. Check it works
Open these on your phone or laptop (replace the domain with yours):

- `https://nyc-trip.pages.dev/api/subway?stops=D15&routes=B,D,F,M` → JSON with `"ok":true` and arrivals at 47–50 Sts
- `https://nyc-trip.pages.dev/api/alerts?routes=F,M,Q70` → `"ok":true` (alerts list may be empty)
- `https://nyc-trip.pages.dev/api/bus?stop=904242` → Q70 at Terminal B (needs the bus key)

Then open the site itself, tap a station, and you should see a green **LIVE** label.

### 5. Install on both phones (do this on Wi-Fi before you fly)
- **iPhone:** open the URL in **Safari** → Share → **Add to Home Screen**.
- **Android:** open in Chrome → menu → **Install app**.
- Open it once from the home screen, allow location, and scroll around Midtown and your Brooklyn
  area on the map so those map areas are saved for offline use.
- Tap **Address card** and type your family's Brooklyn address (saved on that phone only).
- Print `print.html` (link in **How to ride**) and keep a copy in each coat.

## Using it on the trip
- **Back to hotel** (orange button on the map): plans the subway trip from where you are, with live times
  for the first train when online. Works offline from the timetable.
- **Tap any station → I'm here**: pins it. The dark bar at the top then shows live trains from that stop
  on every screen. Tap the bar to see all directions; **Unpin** when you leave.
- **Red/yellow bar**: live MTA alerts on the lines you're likely to use (and your pinned stop's lines).
- **Eat & see → Get there**: plans the trip from where you are (or from the hotel if location is off).
- **Restrooms** layer on the map, and **Near me** shows the nearest good one.

## Editing places
Open `places.js` on github.com, click the pencil, edit, commit. Cloudflare redeploys in about a minute
and the app picks up the change next time it's opened with a connection.

## Notes and limits
- Live times come from the MTA's real-time feeds via your Cloudflare functions (cached 15–60 s).
  Cloudflare's free plan allows 100,000 function requests a day; two phones won't come close.
- Schedules (used offline and as a fallback) are the MTA's published timetable as of Dec 17, 2026,
  including planned work posted by then.
- The trip planner covers the subway with at most one transfer and prefers less walking. For anything
  unusual, the Google Maps / Apple Maps buttons give live re-routing.
- Map tiles © OpenStreetMap contributors © CARTO. Transit data © MTA.
