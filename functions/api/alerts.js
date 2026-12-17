// GET /api/alerts?routes=F,M,E,Q70
// Current MTA service alerts (subway + bus) for the given routes, from the public alerts JSON feed.
import { norm, filterAlerts } from '../../lib/alerts.js';


const URL_ALL = 'https://api-endpoint.mta.info/Dataservice/mtagtfsfeeds/camsys%2Fall-alerts.json';
const json = (o, status = 200) => new Response(JSON.stringify(o), {
  status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
});
export async function onRequestGet({ request, env }) {
  const wanted = new Set((new URL(request.url).searchParams.get('routes') || '').split(',').map(norm).filter(r => /^[A-Z0-9]{1,5}$/.test(r)).slice(0, 30));
  if (!wanted.size) return json({ error: 'bad request' }, 400);
  try {
    const headers = env.MTA_API_KEY ? { 'x-api-key': env.MTA_API_KEY } : {};
    const r = await fetch(URL_ALL, { headers, cf: { cacheTtl: 60, cacheEverything: true } });
    if (!r.ok) return json({ ok: false, error: 'http ' + r.status }, 502);
    const feed = await r.json();
    return json({ ok: true, now: Math.floor(Date.now() / 1000), alerts: filterAlerts(feed, wanted, Math.floor(Date.now() / 1000)) });
  } catch (e) { return json({ ok: false, error: String(e.message || e) }, 502); }
}
