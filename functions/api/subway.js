// GET /api/subway?stops=D15,R15&routes=B,D,F,M,N,Q,R,W
// Live subway arrivals from the MTA's public GTFS-realtime feeds (no key needed).
import { arrivalsFromFeed } from '../../lib/gtfsrt.js';

const BASE = 'https://api-endpoint.mta.info/Dataservice/mtagtfsfeeds/nyct%2F';
const FEED = {
  '1': 'gtfs', '2': 'gtfs', '3': 'gtfs', '4': 'gtfs', '5': 'gtfs', '6': 'gtfs', '6X': 'gtfs', '7': 'gtfs', '7X': 'gtfs', 'GS': 'gtfs',
  'A': 'gtfs-ace', 'C': 'gtfs-ace', 'E': 'gtfs-ace', 'H': 'gtfs-ace', 'FS': 'gtfs-ace',
  'B': 'gtfs-bdfm', 'D': 'gtfs-bdfm', 'F': 'gtfs-bdfm', 'FX': 'gtfs-bdfm', 'M': 'gtfs-bdfm',
  'G': 'gtfs-g', 'J': 'gtfs-jz', 'Z': 'gtfs-jz', 'L': 'gtfs-l',
  'N': 'gtfs-nqrw', 'Q': 'gtfs-nqrw', 'R': 'gtfs-nqrw', 'W': 'gtfs-nqrw', 'SI': 'gtfs-si',
};

const json = (o, status = 200) => new Response(JSON.stringify(o), {
  status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
});

export async function onRequestGet({ request, env }) {
  const u = new URL(request.url);
  const stops = (u.searchParams.get('stops') || '').split(',').filter(s => /^[A-Z0-9]{2,4}$/.test(s)).slice(0, 8);
  const routes = (u.searchParams.get('routes') || '').split(',').filter(r => FEED[r]);
  if (!stops.length || !routes.length) return json({ error: 'bad request' }, 400);
  const feeds = [...new Set(routes.map(r => FEED[r]))].slice(0, 4);
  const now = Math.floor(Date.now() / 1000);
  const parents = new Set(stops);
  const headers = env.MTA_API_KEY ? { 'x-api-key': env.MTA_API_KEY } : {};
  const results = await Promise.all(feeds.map(async f => {
    try {
      const r = await fetch(BASE + f, { headers, cf: { cacheTtl: 20, cacheEverything: true } });
      if (!r.ok) return { f, err: 'http ' + r.status };
      const buf = new Uint8Array(await r.arrayBuffer());
      return { f, ...arrivalsFromFeed(buf, parents, now - 30, now + 90 * 60) };
    } catch (e) { return { f, err: String(e.message || e) }; }
  }));
  const arrivals = results.flatMap(x => x.arrivals || []).sort((a, b) => a.t - b.t);
  const status = Object.fromEntries(results.map(x => [x.f, x.err ? x.err : 'ok']));
  const ok = results.some(x => !x.err);
  return json({ now, ok, status, arrivals }, ok ? 200 : 502);
}
