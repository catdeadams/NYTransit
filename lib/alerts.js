// Helpers for /api/alerts (kept out of functions/ so they aren't routes).
// "Q70+", "Q70-SBS", "M60+", "6X", "FX" -> "Q70", "Q70", "M60", "6", "F"
export const norm = r => String(r || '').toUpperCase().replace(/-SBS$|\+$/, '').replace(/^([0-9F])X$/, '$1');

const pick = t => {
  const tr = t?.translation || [];
  const en = tr.find(x => x.language === 'en') || tr.find(x => !/html/.test(x.language || '')) || tr[0];
  return (en?.text || '').replace(/\s+/g, ' ').trim();
};

export function filterAlerts(feed, wanted, nowSec) {
  const out = [];
  for (const e of feed?.entity || []) {
    const a = e.alert; if (!a) continue;
    const periods = a.active_period || [];
    const active = !periods.length || periods.some(p => (+p.start || 0) <= nowSec && (!+p.end || nowSec <= +p.end));
    if (!active) continue;
    const routes = [...new Set((a.informed_entity || []).map(i => norm(i.route_id)).filter(Boolean))];
    const hit = routes.filter(r => wanted.has(r));
    if (!hit.length) continue;
    const merc = a['transit_realtime.mercury_alert'] || a.mercury_alert || {};
    const type = merc.alert_type || '';
    out.push({
      id: e.id, routes: hit, type,
      planned: /planned|weekday|weekend|part suspended|station notice|boarding change|extra service|reduced service/i.test(type) && !/delay/i.test(type),
      head: pick(a.header_text).slice(0, 300),
      desc: pick(a.description_text).slice(0, 700),
    });
  }
  // unplanned problems (delays, suspensions) first
  out.sort((x, y) => (x.planned - y.planned));
  return out.slice(0, 15);
}

