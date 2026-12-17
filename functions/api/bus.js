// GET /api/bus?stop=904242
// Live bus arrivals from MTA Bus Time (SIRI StopMonitoring). Needs the MTA_BUS_KEY secret set in Cloudflare.

const HOSTS = ['https://bustime-classic.mta.info', 'https://bustime.mta.info'];
const json = (o, status = 200) => new Response(JSON.stringify(o), {
  status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
});

export async function onRequestGet({ request, env }) {
  const stop = new URL(request.url).searchParams.get('stop') || '';
  if (!/^\d{5,7}$/.test(stop)) return json({ error: 'bad request' }, 400);
  if (!env.MTA_BUS_KEY) return json({ error: 'nokey' });
  const q = `/api/siri/stop-monitoring.json?version=2&StopMonitoringDetailLevel=minimum&MonitoringRef=${stop}&key=${encodeURIComponent(env.MTA_BUS_KEY)}`;
  let last = '';
  for (const h of HOSTS) {
    try {
      const r = await fetch(h + q, { cf: { cacheTtl: 15, cacheEverything: true } });
      if (!r.ok) { last = 'http ' + r.status; continue; }
      const d = await r.json();
      const del = d?.Siri?.ServiceDelivery?.StopMonitoringDelivery?.[0];
      const errText = del?.ErrorCondition?.Description || del?.ErrorCondition?.OtherError?.ErrorText;
      if (errText) { last = errText; continue; }
      const now = Math.floor(Date.now() / 1000);
      const arrivals = (del?.MonitoredStopVisit || []).map(v => {
        const j = v.MonitoredVehicleJourney || {}, c = j.MonitoredCall || {};
        const when = c.ExpectedDepartureTime || c.ExpectedArrivalTime || c.AimedDepartureTime || c.AimedArrivalTime;
        const line = Array.isArray(j.PublishedLineName) ? j.PublishedLineName[0] : j.PublishedLineName;
        const dest = Array.isArray(j.DestinationName) ? j.DestinationName[0] : j.DestinationName;
        return {
          line: line || j.LineRef || '', dest: dest || '',
          t: when ? Math.floor(Date.parse(when) / 1000) : null,
          away: c.ArrivalProximityText || (c.Extensions?.Distances?.PresentableDistance) || '',
          stops: c.NumberOfStopsAway ?? c.Extensions?.Distances?.StopsFromCall ?? null,
        };
      }).filter(a => a.t || a.away).slice(0, 8);
      return json({ now, ok: true, arrivals });
    } catch (e) { last = String(e.message || e); }
  }
  return json({ ok: false, error: last }, 502);
}
