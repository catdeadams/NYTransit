// Worker entry: /api/* goes to the live-data handlers, /tiles/* proxies the street map
// (so the CARTO key stays secret and tiles are same-origin for offline caching),
// everything else is the static app.
import * as subway from '../functions/api/subway.js';
import * as bus from '../functions/api/bus.js';
import * as alerts from '../functions/api/alerts.js';

const API = { '/api/subway': subway, '/api/bus': bus, '/api/alerts': alerts };
const TILE = /^\/tiles\/(voyager|dark_all)\/(\d{1,2})\/(\d{1,7})\/(\d{1,7})(@2x)?\.png$/;

async function tile(m, env) {
  const [, style, z, x, y, r] = m;
  if (+z > 20) return new Response('bad tile', { status: 400 });
  const key = env.CARTO_KEY ? `?key=${encodeURIComponent(env.CARTO_KEY)}` : '';
  let up;
  try {
    up = await fetch(`https://basemaps.cartocdn.com/rastertiles/${style}/${z}/${x}/${y}${r || ''}.png${key}`,
      { cf: { cacheTtl: 604800, cacheEverything: true } });
  } catch { return new Response('tile unavailable', { status: 502 }); }
  if (!up.ok) return new Response('tile unavailable', { status: up.status });
  return new Response(up.body, { headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=604800' } });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405 });
    const mod = API[url.pathname];
    if (mod) return mod.onRequestGet({ request, env, ctx });
    const t = url.pathname.match(TILE);
    if (t) return tile(t, env);
    return env.ASSETS.fetch(request);
  },
};
