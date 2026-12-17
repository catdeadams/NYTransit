// Worker entry: /api/* goes to the live-data handlers, everything else is the static app.
import * as subway from '../functions/api/subway.js';
import * as bus from '../functions/api/bus.js';
import * as alerts from '../functions/api/alerts.js';

const API = { '/api/subway': subway, '/api/bus': bus, '/api/alerts': alerts };

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const mod = API[url.pathname];
    if (mod) {
      if (request.method !== 'GET') return new Response('Method not allowed', { status: 405 });
      return mod.onRequestGet({ request, env, ctx });
    }
    return env.ASSETS.fetch(request);
  },
};
