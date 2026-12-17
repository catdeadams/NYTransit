# NYC trip guide

A phone-first web app for the trip: live subway and Q70 bus times, an "I'm here" stop view,
a "Back to hotel" planner that works offline, service alerts, the LaGuardia → hotel plan,
places to eat and see (with rainy-day picks and restrooms), and an address card for taxis.

It's a static site plus a tiny Cloudflare Worker that fetches live MTA data.
No build step, no frameworks, nothing to install.

```
index.html          app shell and styles
app.js              everything the app does
places.js           the places list: edit this to add or change spots
hoods.js            neighborhood outlines + blurbs for the Areas button
transit.json        MTA schedules, stations, line shapes (built Dec 17, 2026)
sw.js               offline support (saves the app and map areas you view)
print.html          printable pocket card
src/index.js        Worker entry: sends /api/* to the live-data handlers
functions/api/      live data: subway.js, bus.js, alerts.js
lib/                small helpers used by the handlers
wrangler.jsonc      Cloudflare config
vendor/             Leaflet map library
```

## Setup (about 15 minutes, all free)

This deploys as a **Cloudflare Worker with static assets** (what you get when you connect a Git repo
under Workers & Pages). `wrangler.jsonc` and `src/index.js` tell Cloudflare what to do.

### 1. Put it on GitHub
Upload everything in this folder to the repo root, keeping the folders. Make sure these three
are included: `wrangler.jsonc`, `src/index.js`, and `.assetsignore` (a "hidden" file on Macs;
on Windows it shows normally).

### 2. Cloudflare build
Workers & Pages → your Worker (`nytransit`) → Settings → Build:
- Build command: *(none)*
- Deploy command: `npx wrangler deploy`
- Root directory: `/`

Push to GitHub (or **Retry build**). Your site is at `https://nytransit.<your-subdomain>.workers.dev`
(shown on the Worker's Overview page under Domains).

If you rename the Worker in Cloudflare, change `"name"` in `wrangler.jsonc` to match.

### 3. Free MTA Bus Time key (for live Q70 times)
1. Go to https://bustime.mta.info/developers and follow **request an API Key**.
   If the form asks for a website/app URL, use your workers.dev address (or the GitHub repo URL).
2. The key arrives by email, usually within half an hour.
3. Cloudflare → your Worker → **Settings → Variables and Secrets → Add** →
   Type **Secret**, Name `MTA_BUS_KEY`, Value = the key → **Deploy**.

Subway times and alerts need no key. Without the bus key the app falls back to the bus schedule.
(If the MTA ever requires a key for subway feeds, add it the same way as `MTA_API_KEY`.)

### 3b. Free CARTO key (for the street map behind the subway lines)
1. Go to https://carto.com/basemaps/apikey, enter your email; the key arrives in about a minute (no account needed).
2. Cloudflare → your Worker → **Settings → Variables and Secrets → Add** →
   Type **Secret**, Name `CARTO_KEY`, Value = the key → **Deploy**.

Without it the map still works, but the street map shows an "API key required" watermark.

### 4. Check it works
- `https://<your-site>/api/subway?stops=D15&routes=B,D,F,M` → `"ok":true` and arrivals at 47–50 Sts
- `https://<your-site>/api/alerts?routes=F,M,Q70` → `"ok":true` (the list may be empty)
- `https://<your-site>/api/bus?stop=904242` → Q70 at Terminal B (needs the bus key)
- `https://<your-site>/tiles/voyager/14/4825/6157.png` → a map image of Midtown with no watermark (needs the CARTO key)

### 5. Install on both phones (on Wi-Fi, before you fly)
- **iPhone:** Safari → Share → **Add to Home Screen**. **Android:** Chrome menu → **Install app**.
- Open it once from the home screen, allow location, and scroll around Midtown and your Brooklyn
  area so those map areas are saved for offline use.
- Tap **Address card** and type your family's Brooklyn address (saved on that phone only).
- Print the pocket card (link in **How to ride**) and keep a copy in each coat.

## Using it on the trip
- **Back to hotel** (orange button on the map): plans the subway trip from where you are, with live times
  for the first train when online. Works offline from the timetable.
- **Tap any station → I'm here**: pins it. The dark bar at the top then shows live trains from that stop
  on every screen. Tap the bar to see all directions; **Unpin** when you leave.
- **Red/yellow bar**: live MTA alerts on the lines you're likely to use (and your pinned stop's lines).
- **Eat & see → Get there**: plans the trip from where you are (or from the hotel if location is off).
- **Restrooms** layer on the map, and **Near me** shows the nearest good one.

## Editing places
Open `places.js` on github.com, click the pencil, edit, commit. Cloudflare rebuilds in about a minute
and the app picks up the change next time it's opened with a connection.

## Notes and limits
- Live times come from the MTA's real-time feeds via your Cloudflare Worker (cached 15–60 s).
  Cloudflare's free plan allows 100,000 Worker requests a day; two phones won't come close.
- Schedules (used offline and as a fallback) are the MTA's published timetable as of Dec 17, 2026,
  including planned work posted by then.
- The trip planner covers the subway with at most one transfer and prefers less walking. For anything
  unusual, the Google Maps / Apple Maps buttons give live re-routing.
- Map tiles © OpenStreetMap contributors © CARTO, fetched through your Worker at /tiles/. Transit data © MTA.


## Neighborhood outlines

`hoods.js` holds the neighborhoods shown by the **Areas** button on the map (outlines from Pediacities via click_that_hood, simplified; Koreatown is hand-drawn). Edit the blurbs there. Google ratings in `places.js` were checked Dec 17, 2026.
