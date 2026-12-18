/* NYC trip guide. Plain script, no build step. */
(() => {
'use strict';
const HOTEL = { name: 'Hotel', addr: '132 W 47th St', la: 40.75868, lo: -73.98255 };
// The user chose to keep this address in the (public) repo, Dec 18, 2026. "Near family" flags in places.js are measured from here.
const FAMILY = { name: "Family's house", addr: '52 Vernon Ave, Apt 1', city: 'Brooklyn, NY 11206', la: 40.69434, lo: -73.95004 };
const Q70_STOPS = { B: '904242', C: '503848' };
const MY_LINES = ['F', 'M', 'E', 'R', '7', 'B', 'D', 'N', 'Q', 'W', '1', '2', '3', 'A', 'C', 'Q70'];
const CATS = {
  french: { n: 'French sandwiches', c: '#0039a6', g: '🥖' }, pizza: { n: 'Pizza', c: '#ee352e', g: '🍕' },
  bagels: { n: 'Bagels', c: '#b5651d', g: '🥯' }, delis: { n: 'Delis', c: '#9f1239', g: '🥪' }, sweets: { n: 'Sweets & bakeries', c: '#b933ad', g: '🍩' },
  icecream: { n: 'Ice cream', c: '#00add0', g: '🍦' }, eats: { n: 'Must-try eats', c: '#00933c', g: '🍜' },
  toys: { n: 'Toy stores', c: '#fccc0a', g: '🧸' }, shops: { n: 'Shops & markets', c: '#0f766e', g: '🛍️' },
  sights: { n: 'Sights & landmarks', c: '#ff6319', g: '⭐' }, history: { n: 'Museums & history', c: '#334155', g: '🏛️' }, bridges: { n: 'Bridges', c: '#0369a1', g: '🌉' }, wc: { n: 'Restrooms', c: '#5b626b', g: 'WC' },
};
const TAGS = { local: 'Local favorite', tourist: 'Touristy', both: 'Locals + tourists' };
const P = window.PLACES || [], HOODS = window.HOODS || [];
const DAYN = { '20261222': 'Tue Dec 22', '20261223': 'Wed Dec 23', '20261224': 'Thu Dec 24', '20261225': 'Fri Dec 25', '20261226': 'Sat Dec 26', '20261227': 'Sun Dec 27' };

/* ---------- small helpers ---------- */
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rad = x => x * Math.PI / 180;
const dist = (a, b, c, d) => { const dl = rad(c - a), dn = rad(d - b); const h = Math.sin(dl / 2) ** 2 + Math.cos(rad(a)) * Math.cos(rad(c)) * Math.sin(dn / 2) ** 2; return 12742000 * Math.asin(Math.sqrt(h)); };
const walkMin = m => Math.max(1, Math.round(m * 1.3 / 78));
const fmt = m => { m = ((Math.round(m) % 1440) + 1440) % 1440; let h = Math.floor(m / 60), mi = m % 60; const ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12; return h + ':' + String(mi).padStart(2, '0') + ' ' + ap; };
const gmap = (la, lo) => `https://www.google.com/maps/dir/?api=1&destination=${la},${lo}&travelmode=transit`;
const amap = (la, lo, n) => `https://maps.apple.com/?daddr=${la},${lo}&dirflg=r&q=${encodeURIComponent(n)}`;
const store = { get(k, d) { try { const v = localStorage.getItem('nyc.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { localStorage.setItem('nyc.' + k, JSON.stringify(v)); } catch {} } };
function nyNow() {
  const p = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date());
  const g = t => p.find(x => x.type === t).value;
  return { ymd: g('year') + g('month') + g('day'), min: +g('hour') * 60 + +g('minute') };
}
function toast(t, ms) { const el = $('#toast'); el.textContent = t; el.style.display = 'block'; clearTimeout(toast.h); toast.h = setTimeout(() => el.style.display = 'none', ms || 4500); }
const titleCase = s => String(s).toLowerCase().replace(/\b([a-z])/g, c => c.toUpperCase());

let D = null; const pc = {};
const times = i => pc[i] || (pc[i] = (() => { let v = 0; return D.pool[i].split('.').map(x => v += parseInt(x, 16)); })());
const baseRoute = r => r === 'Q70+' ? 'Q70' : r === 'M60+' ? 'M60' : /^[0-9F]X$/.test(r) ? r[0] : r;
function bullet(r, size) {
  const ro = D ? D.routes[r] : null; const c = ro ? ro.c : '#808183', t = ro ? ro.t : '#fff';
  let n = ro ? ro.n : r; if (r === 'GS') n = 'S'; n = baseRoute(n === 'Q70-SBS' ? 'Q70' : n === 'M60-SBS' ? 'M60' : n);
  const bus = (ro && ro.bus) || /^[QMB]\d/.test(r);
  const sz = size ? `width:${size}px;height:${size}px;` : '';
  return `<span class="bul" style="background:${c};color:${t};${sz}${bus ? 'border-radius:6px;width:auto;padding:0 6px;font-size:12px;' : ''}" title="${esc(ro ? ro.l : r)}">${esc(n)}</span>`;
}

/* ---------- schedule context ---------- */
function schedCtx() {
  const sel = $('#day').value, n = nyNow();
  if (sel === 'auto') return D.dates.includes(n.ymd) ? { day: n.ymd, min: n.min, label: "today's schedule", today: true } : { day: '20261222', min: n.min, label: 'Tue Dec 22 schedule at the current time' };
  return { day: sel, min: n.min, label: DAYN[sel] + ' schedule' };
}
function nextDeps(svc, ctx) {
  const di = D.dates.indexOf(ctx.day);
  const t = svc[ctx.day] != null ? times(svc[ctx.day]) : [];
  const prev = di > 0 ? D.dates[di - 1] : null;
  const tp = prev && svc[prev] != null ? times(svc[prev]).filter(x => x >= 1440).map(x => x - 1440) : [];
  const all = [...tp, ...t].sort((a, b) => a - b);
  return { nx: all.filter(x => x >= ctx.min).slice(0, 4), hr: all.filter(x => x >= ctx.min && x < ctx.min + 60).length, any: all.length };
}

/* ---------- stations ---------- */
let idx = {}; // stop id -> station
const stRoutes = s => [...new Set(Object.keys(s.s).map(k => k.split('|')[0]).filter(r => !/X$/.test(r)))];
const stRoutesAll = s => [...new Set(Object.keys(s.s).map(k => k.split('|')[0]))];
const nearestStations = (la, lo, k, bus) => D.stations.filter(s => !!s.bus === !!bus).map(s => ({ s, d: dist(la, lo, s.la, s.lo) })).sort((a, b) => a.d - b.d).slice(0, k || 2);
function headsignFor(s, r, d) { const k = Object.keys(s.s).find(k => k.startsWith(r + '|' + d + '|')); return k ? k.split('|')[2] : ''; }

/* ---------- live data ---------- */
const liveCache = {};
let online = navigator.onLine;
async function getJSON(url) {
  const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 9000);
  try { const r = await fetch(url, { signal: ctl.signal, cache: 'no-store' }); const j = await r.json().catch(() => null); return j; }
  catch { return null; } finally { clearTimeout(tm); }
}
async function liveFor(s) {
  const key = s.ids.join(',');
  const c = liveCache[key]; if (c && Date.now() - c.at < 25000) return c.v;
  let v = null;
  if (s.bus) {
    const j = await getJSON('/api/bus?stop=' + s.ids[0]);
    if (j && j.ok) v = { kind: 'bus', now: j.now, rows: j.arrivals };
    else if (j && j.error === 'nokey') v = { kind: 'nokey' };
  } else {
    const j = await getJSON(`/api/subway?stops=${s.ids.join(',')}&routes=${stRoutesAll(s).join(',')}`);
    if (j && j.ok) v = { kind: 'subway', now: j.now, rows: j.arrivals };
  }
  liveCache[key] = { at: Date.now(), v };
  return v;
}
function groupLive(s, v) {
  const nowS = Math.floor(Date.now() / 1000); const g = {};
  if (v.kind === 'subway') {
    for (const a of v.rows) {
      const r = baseRoute(a.r), k = r + '|' + a.d;
      (g[k] = g[k] || { r: a.r === 'GS' ? 'GS' : r, h: headsignFor(s, a.r, a.d) || headsignFor(s, r, a.d) || (a.d === 'N' ? 'Uptown' : 'Downtown'), m: [], x: /X$/.test(a.r) }).m.push(Math.max(0, Math.round((a.t - nowS) / 60)));
    }
  } else if (v.kind === 'bus') {
    for (const a of v.rows) {
      const k = a.line + '|' + a.dest;
      const m = a.t ? Math.max(0, Math.round((a.t - nowS) / 60)) : null;
      // label with this arrival's own line (some stops serve two buses), using the schedule's route id when it matches
      const line = String(a.line).toUpperCase().replace(/[^A-Z0-9].*$/, '');
      const sk = Object.keys(s.s || {}).map(x => x.split('|')[0]).find(x => x.replace(/[^A-Z0-9].*$/, '') === line);
      (g[k] = g[k] || { r: sk || a.line, h: titleCase(a.dest), m: [], away: [] }).m.push(m);
      g[k].away.push(a.away);
    }
  }
  return Object.values(g).map(o => ({ ...o, m: o.m.filter(x => x != null).sort((a, b) => a - b).slice(0, 4) }))
    .sort((a, b) => a.r.localeCompare(b.r) || a.h.localeCompare(b.h));
}
const minsTxt = m => m === 0 ? 'Now' : m + ' min';

/* ---------- views ---------- */
const views = ['map', 'airport', 'places', 'ride']; let map = null;
function setHH() { document.documentElement.style.setProperty('--hh', $('header').offsetHeight + 'px'); if (map) map.invalidateSize(); }
function route() {
  let h = location.hash.slice(1); if (!views.includes(h)) h = 'map';
  $$('.view').forEach(v => v.classList.toggle('on', v.id === 'v-' + h));
  $$('nav a').forEach(a => a.setAttribute('aria-current', a.getAttribute('href') === '#' + h ? 'page' : 'false'));
  scrollTo(0, 0); setTimeout(setHH, 30);
}
addEventListener('hashchange', route); addEventListener('resize', setHH);

/* ---------- modal ---------- */
function modal(html) { $('#mbox').innerHTML = html; $('#modal').classList.add('on'); }
function closeModal() { $('#modal').classList.remove('on'); }
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal' || e.target.closest('.x')) closeModal(); });

/* ---------- address card ---------- */
function cardHTML() {
  const hn = store.get('hotelName', ''), fam = store.get('famAddr', '') || FAMILY.addr, which = store.get('cardWhich', 'hotel');
  const big = which === 'fam' ? `<div class="a1">${esc(fam)}</div><div class="a2">${fam === FAMILY.addr ? FAMILY.city : 'Brooklyn, NY'}</div>` :
    `${hn ? `<div class="a2" style="margin:0 0 6px">${esc(hn)}</div>` : ''}<div class="a1">132 West 47th Street</div><div class="a2">between 6th &amp; 7th Avenues · Manhattan, NY 10036</div>`;
  return `<div class="sh-top"><h2>Show the driver</h2><button class="x" aria-label="Close">×</button></div>
  <div class="btns"><button class="btn ${which === 'hotel' ? '' : 'alt'} sm" data-card="hotel">Hotel</button><button class="btn ${which === 'fam' ? '' : 'alt'} sm" data-card="fam">Family in Brooklyn</button></div>
  <div class="drv">${big}</div>
  <label class="field">Hotel name (optional)<input id="hn" value="${esc(hn)}" autocomplete="off"></label>
  <label class="field">Family's Brooklyn address (edit if needed; clear it to go back to ${esc(FAMILY.addr)})<input id="fa" value="${esc(fam)}" placeholder="Street address" autocomplete="off"></label>
  <div class="btns"><a class="btn alt" href="print" target="_blank">Printable pocket card</a>${which === 'fam' ? `<a class="btn alt" target="_blank" rel="noopener" href="${gmap(FAMILY.la, FAMILY.lo)}">Directions to family</a>` : `<a class="btn alt" target="_blank" rel="noopener" href="${gmap(HOTEL.la, HOTEL.lo)}">Directions to hotel</a>`}</div>
  <p class="note">Your edits are saved on this phone only.</p>`;
}
$('#cardbtn').addEventListener('click', () => modal(cardHTML()));
$('#mbox').addEventListener('input', e => { if (e.target.id === 'hn') store.set('hotelName', e.target.value); if (e.target.id === 'fa') store.set('famAddr', e.target.value); });
$('#mbox').addEventListener('change', e => { if (e.target.id === 'hn' || e.target.id === 'fa') modal(cardHTML()); });
$('#mbox').addEventListener('click', e => { const b = e.target.closest('[data-card]'); if (b) { store.set('cardWhich', b.dataset.card); modal(cardHTML()); } });

/* ---------- alerts ---------- */
let alerts = [];
function watchedRoutes() { const pin = pinned(); return [...new Set([...MY_LINES, ...(pin ? stRoutes(pin).map(baseRoute) : [])])]; }
async function loadAlerts() {
  if (!D) return;
  const j = await getJSON('/api/alerts?routes=' + encodeURIComponent(watchedRoutes().join(',')));
  if (!j || !j.ok) { $('#alertbar').classList.remove('on'); return; }
  alerts = j.alerts || [];
  const bad = alerts.filter(a => !a.planned);
  const bar = $('#alertbar');
  if (!alerts.length) { bar.classList.remove('on'); return; }
  const lines = [...new Set((bad.length ? bad : alerts).flatMap(a => a.routes))].slice(0, 6);
  bar.className = 'strip on' + (bad.length ? ' bad' : '');
  bar.innerHTML = `<span>${bad.length ? 'Service problem' : 'Planned changes'}:</span>${lines.map(r => bullet(r === 'Q70' ? 'Q70+' : r, 22)).join('')}<span style="margin-left:auto">Details ›</span>`;
}
$('#alertbar').addEventListener('click', () => modal(`<div class="sh-top"><h2>Service alerts</h2><button class="x" aria-label="Close">×</button></div><p class="sub">Live from the MTA for the lines you're likely to use.</p>${alerts.map(a => `<div class="al"><div class="row">${a.routes.map(r => bullet(r === 'Q70' ? 'Q70+' : r, 24)).join('')}<b>${esc(a.type || (a.planned ? 'Planned work' : 'Alert'))}</b></div><p><b>${esc(a.head)}</b></p>${a.desc ? `<p class="sm">${esc(a.desc)}</p>` : ''}</div>`).join('') || '<p>No alerts right now.</p>'}`));

/* ---------- "I'm here" pinned stop ---------- */
function pinned() { const k = store.get('pin', null); return k && D ? D.stations.find(s => s.ids.join(',') === k) : null; }
function setPin(s) { store.set('pin', s ? s.ids.join(',') : null); renderPin(); loadAlerts(); }
async function renderPin() {
  const s = pinned(), bar = $('#pinbar');
  if (!s) { bar.classList.remove('on'); setHH(); return; }
  bar.classList.add('on');
  let body = '';
  const v = online ? await liveFor(s) : null;
  if (v && (v.kind === 'subway' || v.kind === 'bus')) {
    const g = groupLive(s, v);
    body = g.slice(0, 6).map(o => `<span>${bullet(o.r, 22)} ${esc(o.h.split(/[-\/]/)[0].slice(0, 14))} <b>${o.m.length ? minsTxt(o.m[0]) : '–'}</b></span>`).join('') || 'No trains reported';
    body = `<span class="live">LIVE</span>` + body;
  } else {
    const ctx = schedCtx();
    body = Object.entries(s.s).map(([k, svc]) => { const [r, , h] = k.split('|'); const x = nextDeps(svc, ctx); return x.nx.length ? `<span>${bullet(r, 22)} ${esc((s.bus ? titleCase(h) : h).split(/[-\/]/)[0].slice(0, 14))} <b>${fmt(x.nx[0])}</b></span>` : ''; }).join('');
    body = `<span class="sched">SCHEDULED</span>` + body;
  }
  bar.innerHTML = `<span class="pt"><b>${esc(s.n)}</b>${body}</span><span>›</span>`;
  setHH();
}
$('#pinbar').addEventListener('click', () => { const s = pinned(); if (!s) return; location.hash = 'map'; setTimeout(() => openStation(s, true), 80); });

/* ---------- places list ---------- */
let fCat = store.get('fcat', 'all'), fArea = 'all', fHood = null, fSort = 'rated', me = null;
if (!(fCat in CATS) && fCat !== 'all' && fCat !== 'rain') fCat = 'all';
const NEAR_HOTEL = 1300; // meters (~0.8 mi)
const AREAS = [['all', 'Everywhere'], ['hotel', 'Near hotel'], ['fam', 'Near family'], ['Manhattan', 'Manhattan'], ['Brooklyn', 'Brooklyn'], ['hoods', 'Neighborhoods']];
const catOK = p => fCat === 'all' ? p.cat !== 'wc' : fCat === 'rain' ? p.rain && p.cat !== 'wc' : p.cat === fCat;
const hoodOf = id => HOODS.find(h => h.id === id);
const inHood = (h, p) => h.r.some(r => inPoly(p.la, p.lo, r));
const areaOK = p => fHood ? inHood(hoodOf(fHood), p) : fArea === 'all' || fArea === 'hoods' ? true : fArea === 'hotel' ? dist(HOTEL.la, HOTEL.lo, p.la, p.lo) <= NEAR_HOTEL : fArea === 'fam' ? !!p.fam : p.area === fArea;
const gplace = p => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.gq || p.name + ', ' + p.addr + (p.area === 'Brooklyn' ? ', Brooklyn' : ', New York'))}${p.pid ? '&query_place_id=' + p.pid : ''}`;
const goPt = p => p.go ? { la: p.go.la, lo: p.go.lo, name: p.go.name } : { la: p.la, lo: p.lo, name: p.name };
const telHref = t => 'tel:+1' + String(t).replace(/\D/g, '');
function stars(g) { const pc = Math.max(0, Math.min(100, g / 5 * 100)); return `<span class="stars" aria-hidden="true" style="background:linear-gradient(90deg,#f5a623 ${pc}%,var(--line) ${pc}%);-webkit-background-clip:text;background-clip:text">★★★★★</span>`; }
const rating = p => p.g ? `<a class="rate" target="_blank" rel="noopener" href="${gplace(p)}"><b>${p.g.toFixed(1)}</b>${stars(p.g)}${p.gn ? `<span>(${p.gn.toLocaleString('en-US')})</span>` : ''}<span class="gsrc">Google</span></a>` : '';
const tagsFor = p => p.cat === 'wc' ? (p.ct === 'yes' ? '<span class="tag t-local">Changing table</span>' : '') : `<span class="tag t-${p.tag}">${TAGS[p.tag]}</span>${p.rain ? '<span class="tag t-rain">Rainy day</span>' : ''}${p.fam ? '<span class="tag t-fam">Near family</span>' : ''}`;
const countFor = k => P.filter(p => (k === 'all' ? p.cat !== 'wc' : k === 'rain' ? p.rain && p.cat !== 'wc' : p.cat === k) && areaOK(p)).length;
function catChips() {
  return [['all', 'All', ''], ['rain', 'Rainy day', '☔'], ...Object.entries(CATS).filter(([k]) => k !== 'wc').map(([k, v]) => [k, v.n, v.g])]
    .map(([k, n, g]) => `<button class="chip" data-cat="${k}" aria-pressed="${k === fCat}"${CATS[k] ? ` style="--cc:${CATS[k].c}"` : ''}>${g ? `<span class="cg">${g}</span>` : ''}${esc(n)}</button>`).join('');
}
function renderChips() {
  $('#cats').innerHTML = catChips().replace(/(data-cat="[^"]+"[^>]*>)(.*?)<\/button>/g, (m, a, b) => { const k = a.match(/data-cat="([^"]+)"/)[1]; return `${a}${b} <span class="cnt">${countFor(k)}</span></button>`; });
  $('#areas').innerHTML = AREAS.map(([k, n]) => `<button class="chip" data-area="${k}" aria-pressed="${!fHood && k === fArea}">${n}</button>`).join('')
    + (fHood ? `<button class="chip" data-area="all" aria-pressed="true">In ${esc(hoodOf(fHood).n)} ×</button>` : '');
  $('#sorts').innerHTML = fArea === 'hoods' && !fHood ? '' : `<span class="sm">Sort:</span>${[['rated', 'Top rated'], ['near', me ? 'Closest to me' : 'Closest to hotel'], ['az', 'A–Z']].map(([k, n]) => `<button class="chip sm" data-sort="${k}" aria-pressed="${k === fSort}">${n}</button>`).join('')}`;
  const mc = $('#mcats'); if (mc) mc.innerHTML = catChips();
}
function placeActs(p, inSheet) {
  return `<div class="acts">
    <button class="act pri" data-go="${p.id}"><i>➜</i>${p.span && p.go ? "Go see it" : "Get there"}</button>
    ${p.web ? `<a class="act" target="_blank" rel="noopener" href="${esc(p.web)}"><i>🌐</i>Website</a>` : ''}
    ${p.tel ? `<a class="act" href="${telHref(p.tel)}"><i>📞</i>Call</a>` : ''}
    <a class="act" target="_blank" rel="noopener" href="${gplace(p)}"><i>📍</i>Google Maps</a>
    ${inSheet ? `<a class="act" target="_blank" rel="noopener" href="${amap(p.la, p.lo, p.name)}"><i>🗺️</i>Apple Maps</a>` : `<button class="act" data-show="${p.id}"><i>🧭</i>On map</button>`}
  </div>`;
}
function placeCard(p) {
  const c = CATS[p.cat], gp = goPt(p); const ns = D ? (p._ns || (p._ns = nearestStations(gp.la, gp.lo, 1)[0])) : null; // cached: places don't move
  const near = ns ? `Nearest subway${p.go ? " to the ferry" : ""}: <b>${esc(ns.s.n)}</b> ${stRoutes(ns.s).map(r => bullet(r, 20)).join(' ')} · ${walkMin(ns.d)} min walk` : '';
  const fromMe = me ? ` · ${(dist(me[0], me[1], p.la, p.lo) / 1609).toFixed(1)} mi from you` : '';
  return `<article class="pc" style="--c:${c.c}"><h3>${esc(p.name)}</h3>${rating(p)}<div class="meta"><span class="cg">${c.g}</span> ${esc(c.n)} · ${esc(p.hood)}${fromMe}</div><div>${tagsFor(p)}</div><p class="why">${esc(p.why)}</p>${p.kid ? `<p class="kid"><b>Toddler:</b> ${esc(p.kid)}</p>` : ''}<p class="meta">${esc(p.addr)}<br>${esc(p.hours)}${p.hol ? `<br><b>${esc(p.hol)}</b>` : ''}</p><p class="meta">${near}</p>${placeActs(p)}</article>`;
}
function hoodCard(h) {
  const n = P.filter(p => p.cat !== 'wc' && inHood(h, p)).length;
  return `<article class="pc" style="--c:#7c3aed"><h3>${esc(h.n)}</h3><div class="meta">${esc(h.b)}${n ? ` · ${n} saved place${n > 1 ? 's' : ''}` : ''}</div><p class="why">${esc(h.t)}</p><div class="acts"><button class="act pri" data-hood="${h.id}"><i>🧭</i>Show on map</button>${n ? `<button class="act" data-hoodlist="${h.id}"><i>📋</i>Places here</button>` : ''}</div></article>`;
}
function renderPlaces() {
  if (fArea === 'hoods' && !fHood) { $('#plist').innerHTML = HOODS.map(hoodCard).join(''); $('#pcount').textContent = `${HOODS.length} neighborhoods worth a wander. Tap Show on map to outline one.`; return; }
  const list = P.filter(p => catOK(p) && areaOK(p));
  const o = me || [HOTEL.la, HOTEL.lo];
  if (fSort === 'near') list.sort((a, b) => dist(o[0], o[1], a.la, a.lo) - dist(o[0], o[1], b.la, b.lo));
  else if (fSort === 'az') list.sort((a, b) => a.name.localeCompare(b.name));
  else list.sort((a, b) => (b.g || 0) - (a.g || 0) || (b.gn || 0) - (a.gn || 0));
  $('#pcount').textContent = `${list.length} place${list.length === 1 ? '' : 's'}`;
  $('#plist').innerHTML = list.map(placeCard).join('') || '<p>Nothing in this filter.</p>';
}
function setCat(k) { fCat = k; store.set('fcat', k); renderChips(); renderPlaces(); if (map) refreshPlaceLayer(); }
document.addEventListener('click', e => {
  const t = e.target.closest('[data-cat],[data-area],[data-sort],[data-hood],[data-hoodlist],[data-show],[data-go],[data-st],[data-pin],[data-unpin]'); if (!t) return;
  if (t.dataset.cat) setCat(t.dataset.cat);
  else if (t.dataset.area) { fArea = t.dataset.area; fHood = null; renderChips(); renderPlaces(); }
  else if (t.dataset.sort) { fSort = t.dataset.sort; renderChips(); renderPlaces(); }
  else if (t.dataset.hood) { location.hash = 'map'; setTimeout(() => openHood(hoodOf(t.dataset.hood), true), 120); }
  else if (t.dataset.hoodlist) { fHood = t.dataset.hoodlist; fArea = 'all'; if (fCat === 'rain') fCat = 'all'; location.hash = 'places'; renderChips(); renderPlaces(); }
  else if (t.dataset.show) { location.hash = 'map'; setTimeout(() => openPlace(P.find(p => p.id === t.dataset.show), true), 120); }
  else if (t.dataset.go) { const p = P.find(p => p.id === t.dataset.go), g = goPt(p); location.hash = 'map'; setTimeout(() => tripTo(g), 120); }
  else if (t.dataset.st) { openStation(D.stations[+t.dataset.st], true); }
  else if (t.dataset.pin) { const s = D.stations[+t.dataset.pin]; setPin(s); toast(`Pinned ${s.n}. Live times show in the bar at the top.`); openStation(s); }
  else if (t.dataset.unpin != null) { setPin(null); closeSheet(); }
});

/* ---------- map ---------- */
let L_lines, L_bus, L_st, L_busst, L_places, L_wc, L_bridges, L_hoods, L_hlabels, selHood = null, L_route, L_me, sheetTimer = null, sheetStation = null;
function sheet(html) { const s = $('#sheet'); s.innerHTML = html; s.classList.add('on'); }
function closeSheet() { $('#sheet').classList.remove('on'); clearInterval(sheetTimer); sheetStation = null; }
$('#sheet').addEventListener('click', e => { if (e.target.closest('.x')) closeSheet(); });
const dirBtns = (la, lo, n) => `<a class="btn alt" target="_blank" rel="noopener" href="${gmap(la, lo)}">Google Maps</a><a class="btn alt" target="_blank" rel="noopener" href="${amap(la, lo, n)}">Apple Maps</a>`;

function scheduleRows(s) {
  const ctx = schedCtx();
  return Object.entries(s.s).map(([k, svc]) => { const [r, d, h] = k.split('|'); return { r, h, x: nextDeps(svc, ctx) }; })
    .filter(o => o.x.any && (o.x.nx.length || !/X$/.test(o.r)))
    .sort((a, b) => a.r.localeCompare(b.r) || a.h.localeCompare(b.h))
    .map(o => `<div class="dep">${bullet(o.r)}<div><b>toward ${esc(s.bus ? titleCase(o.h) : o.h)}${/X$/.test(o.r) ? ' (express)' : ''}</b><div class="times">${o.x.nx.length ? o.x.nx.map(m => `<span>${fmt(m)}</span>`).join('') : '<span>No more trips today</span>'}</div><div class="hw">${o.x.hr >= 2 ? `about every ${Math.round(60 / o.x.hr)} min this hour` : o.x.hr ? '1 trip this hour' : ''}</div></div></div>`).join('');
}
function stationHTML(s, v) {
  const i = D.stations.indexOf(s), isPin = pinned() === s;
  let live = '';
  if (v && (v.kind === 'subway' || v.kind === 'bus')) {
    const g = groupLive(s, v);
    live = `<div class="sub"><span class="live">LIVE</span> updates every 30 seconds</div>` + (g.map(o => `<div class="dep">${bullet(o.r)}<div><b>toward ${esc(o.h)}${o.x ? ' (express)' : ''}</b><div class="row"><span class="mins">${o.m.length ? minsTxt(o.m[0]) : '–'}</span><span class="times">${o.m.slice(1).map(m => `<span>${m} min</span>`).join('')}</span></div>${o.away && o.away[0] ? `<div class="hw">${esc(o.away[0])}</div>` : ''}</div></div>`).join('') || '<p>No arrivals reported right now. Scheduled times below.</p>');
  } else if (v && v.kind === 'nokey') live = `<p class="note">Live bus times need the MTA Bus Time key (see README). Showing scheduled times.</p>`;
  else if (!online) live = `<p class="note">Offline: showing scheduled times.</p>`;
  else if (v === undefined) live = `<p class="note">Checking live times…</p>`;
  else live = `<p class="note">Live times unavailable right now; showing scheduled times.</p>`;
  const showSched = !(v && (v.kind === 'subway' || v.kind === 'bus'));
  return `<div class="sh-top"><h2>${esc(s.n)}</h2><button class="x" aria-label="Close">×</button></div>
  <div class="btns">${isPin ? '<button class="btn alt" data-unpin>Unpin</button>' : `<button class="btn acc" data-pin="${i}">I'm here</button>`}${dirBtns(s.la, s.lo, s.n)}</div>
  ${live}
  ${showSched ? `<div class="sub">Scheduled, ${esc(schedCtx().label)}</div>${scheduleRows(s)}` : `<details><summary class="sub" style="cursor:pointer">Scheduled times</summary>${scheduleRows(s)}</details>`}
  <p class="note">Live times come from the MTA's real-time feed; scheduled times from its published timetable.</p>`;
}
async function openStation(s, fly) {
  if (!s) return;
  sheetStation = s; clearInterval(sheetTimer);
  sheet(stationHTML(s, online ? undefined : null));
  if (fly && map) map.flyTo([s.la, s.lo], 16, { duration: .6 });
  const refresh = async () => { if (sheetStation !== s) return; const v = online ? await liveFor(s) : null; if (sheetStation === s) sheet(stationHTML(s, v)); };
  refresh(); sheetTimer = setInterval(() => { if (document.visibilityState === 'visible') { delete liveCache[s.ids.join(',')]; refresh(); } }, 30000);
}
function nearList(ns) {
  return ns.map(o => `<div class="dep"><div>${stRoutes(o.s).map(r => bullet(r, 22)).join(' ')}</div><div><b>${esc(o.s.n)}</b> · ${walkMin(o.d)} min walk<br><button class="btn alt sm" style="margin-top:6px" data-st="${D.stations.indexOf(o.s)}">Trains here</button></div></div>`).join('');
}
function openPlace(p, fly) {
  if (!p) return; const c = CATS[p.cat], gp = goPt(p); const ns = nearestStations(gp.la, gp.lo, 2);
  clearInterval(sheetTimer); sheetStation = null;
  sheet(`<div class="sh-top"><h2>${esc(p.name)}</h2><button class="x" aria-label="Close">×</button></div>${rating(p)}<div class="sub"><span class="cg">${c.g}</span> ${esc(c.n)} · ${esc(p.hood)}</div><div>${tagsFor(p)}</div>${placeActs(p, true)}<p>${esc(p.why)}</p>${p.kid ? `<p><b>Toddler:</b> ${esc(p.kid)}</p>` : ''}<p class="sub">📍 ${esc(p.addr)}<br>🕒 ${esc(p.hours)}${p.hol ? '<br><b>' + esc(p.hol) + '</b>' : ''}${p.tel ? `<br>📞 <a href="${telHref(p.tel)}">${esc(p.tel)}</a>` : ''}</p><h3 style="font-size:16px;margin-top:12px">Closest subway${p.go ? ' to ' + esc(p.go.name) : ''}</h3>${nearList(ns)}`);
  if (fly && map) flyAbove(L.latLng(p.la, p.lo).toBounds(120), 16);
}
function openFamily() {
  clearInterval(sheetTimer); sheetStation = null;
  sheet(`<div class="sh-top"><h2>${esc(FAMILY.name)}</h2><button class="x" aria-label="Close">×</button></div><div class="sub">${esc(FAMILY.addr)} · ${esc(FAMILY.city)}</div>
  <div class="acts"><button class="act pri" id="famgo"><i>➜</i>Get there</button><button class="act" id="famcard"><i>🪪</i>Address card</button><a class="act" target="_blank" rel="noopener" href="${gmap(FAMILY.la, FAMILY.lo)}"><i>📍</i>Google Maps</a><a class="act" target="_blank" rel="noopener" href="${amap(FAMILY.la, FAMILY.lo, FAMILY.addr)}"><i>🗺️</i>Apple Maps</a></div>
  <h3 style="font-size:16px;margin-top:12px">Closest subway</h3>${nearList(nearestStations(FAMILY.la, FAMILY.lo, 3))}`);
  $('#famgo').onclick = () => tripTo({ la: FAMILY.la, lo: FAMILY.lo, name: FAMILY.name });
  $('#famcard').onclick = () => { store.set('cardWhich', 'fam'); modal(cardHTML()); };
}
function flyAbove(b, z) { const wide = innerWidth >= 900, sh = $('#sheet').offsetHeight; map.flyToBounds(b, { paddingTopLeft: [20, 120], paddingBottomRight: wide ? [450, 20] : [20, Math.min(sh, innerHeight * .6) + 10], maxZoom: z, duration: .6 }); }
function openHood(h, fly) {
  if (!h) return; clearInterval(sheetTimer); sheetStation = null;
  if (map && !map.hasLayer(L_hoods)) { map.addLayer(L_hoods); $('[data-layer="hoods"]').setAttribute('aria-pressed', 'true'); hoodLabels(); }
  selHood = h.id; styleHoods();
  const ps = P.filter(p => p.cat !== 'wc' && inHood(h, p)).sort((a, b) => (b.g || 0) - (a.g || 0));
  sheet(`<div class="sh-top"><h2>${esc(h.n)}</h2><button class="x" aria-label="Close">×</button></div><div class="sub">${esc(h.b)} · neighborhood</div><p>${esc(h.t)}</p>
  <div class="acts">${ps.length ? `<button class="act pri" data-hoodlist="${h.id}"><i>📋</i>List places</button>` : ''}<a class="act" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(h.n + ', ' + (h.b === 'Brooklyn' ? 'Brooklyn' : 'Manhattan') + ', NY')}"><i>📍</i>Google Maps</a></div>
  ${ps.length ? `<h3 style="font-size:16px;margin-top:12px">Saved places here (${ps.length})</h3>${ps.map(p => `<div class="dep"><div class="pin" style="width:28px;height:28px;background:${CATS[p.cat].c};font-size:15px">${p.icon || CATS[p.cat].g}</div><div><b>${esc(p.name)}</b>${p.g ? ` · ${p.g.toFixed(1)}★` : ''}<br><button class="btn alt sm" style="margin-top:6px" data-show="${p.id}">Details</button></div></div>`).join('')}` : '<p class="note">No saved places inside this outline yet. It is still a great walk.</p>'}`);
  if (fly && map) flyAbove(L.latLngBounds(h.r.flat()), 16);
}

/* ---------- theme (light / dark / auto) ---------- */
const THEMES = ['light', 'dark', 'auto'];
const themePref = () => { const t = store.get('theme', 'light'); return THEMES.includes(t) ? t : 'light'; };
const isDark = () => themePref() === 'dark' || (themePref() === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
let tilesLayer = null, landLayer = null, tilesShown = false;
const tileUrl = () => `/tiles/${isDark() ? 'dark_all' : 'voyager'}/{z}/{x}/{y}{r}.png`;
const landStyle = () => ({ color: isDark() ? '#3a3f47' : '#c9c4b5', weight: 1, fillColor: isDark() ? '#1b1e22' : '#f4f2ec', fillOpacity: tilesShown ? 0 : 1, opacity: tilesShown ? 0 : 1 });
function applyTheme() {
  const t = themePref();
  document.documentElement.dataset.theme = t === 'auto' ? '' : t;
  const b = $('#theme'); if (b) b.textContent = t === 'light' ? 'Light' : t === 'dark' ? 'Dark' : 'Auto';
  if (tilesLayer) tilesLayer.setUrl(tileUrl());
  if (landLayer) landLayer.eachLayer(l => l.setStyle(landStyle()));
}
$('#theme').addEventListener('click', () => { store.set('theme', THEMES[(THEMES.indexOf(themePref()) + 1) % 3]); applyTheme(); toast('Theme: ' + $('#theme').textContent + (themePref() === 'auto' ? ' (follows your phone)' : ''), 2000); });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (themePref() === 'auto') applyTheme(); });
applyTheme();

function refreshPlaceLayer() {
  if (!L_places) return; L_places.clearLayers();
  P.forEach(p => { if (p.cat !== 'wc' && !p.span && catOK(p)) p._mk.addTo(L_places); });
  const mc = $('#mcats'); if (mc) mc.innerHTML = catChips();
}
function styleHoods() {
  HOODS.forEach(h => h._poly && h._poly.setStyle(h.id === selHood ? { color: '#7c3aed', weight: 3, dashArray: null, fillColor: '#7c3aed', fillOpacity: .18 } : { color: '#7c3aed', weight: 2, dashArray: '5 5', fillColor: '#7c3aed', fillOpacity: .06 }));
}
function hoodLabels() { if (!map) return; (map.hasLayer(L_hoods) && map.getZoom() >= 12) ? map.addLayer(L_hlabels) : map.removeLayer(L_hlabels); }
function labelPt(h) {
  const r = h.r.reduce((a, b) => b.length > a.length ? b : a); let la = 0, lo = 0; r.forEach(p => { la += p[0]; lo += p[1]; }); la /= r.length; lo /= r.length;
  if (inPoly(la, lo, r)) return [la, lo];
  const b = L.latLngBounds(r), c = b.getCenter(); return inPoly(c.lat, c.lng, r) ? [c.lat, c.lng] : r[0];
}
window.nyc = { get map() { return map; } }; // handy for debugging in the browser console
function initMap() {
  map = L.map('m', { zoomControl: false, preferCanvas: true }).setView([HOTEL.la, HOTEL.lo], 14);
  L.control.zoom({ position: 'bottomright' }).addTo(map);
  const land = landLayer = L.layerGroup(D.boroughs.map(b => L.polygon(b.r, { ...landStyle(), interactive: false }))).addTo(map);
  const tiles = tilesLayer = L.tileLayer(tileUrl(), { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a> · MTA' });
  tiles.addTo(map);
  // street map tiles sit on top of the simple land outline; if a tile can't load offline, the outline shows through
  tiles.on('tileload', () => { if (!tilesShown) { tilesShown = true; land.eachLayer(l => l.setStyle(landStyle())); } });
  L_lines = L.layerGroup(); L_bus = L.layerGroup();
  D.shapes.forEach(sh => { const r = D.routes[sh.r]; if (!r) return; (r.bus ? L.polyline(sh.p, { color: r.c, weight: 3, opacity: .85, dashArray: '6 6', interactive: false }).addTo(L_bus) : L.polyline(sh.p, { color: r.c, weight: 4, opacity: .9, interactive: false }).addTo(L_lines)); });
  L_lines.addTo(map);
  L_st = L.layerGroup(); L_busst = L.layerGroup();
  D.stations.forEach(s => {
    const mk = L.circleMarker([s.la, s.lo], s.bus ? { radius: 5, color: '#006cb7', weight: 2, fillColor: '#fff', fillOpacity: 1, bubblingMouseEvents: false } : { radius: 5, color: '#111', weight: 2, fillColor: '#fff', fillOpacity: 1, bubblingMouseEvents: false });
    mk.bindTooltip(s.n, { direction: 'top' }); mk.on('click', () => openStation(s)); mk.addTo(s.bus ? L_busst : L_st);
  });
  L_st.addTo(map);
  L_places = L.layerGroup(); L_wc = L.layerGroup(); L_bridges = L.layerGroup();
  P.forEach(p => {
    const c = CATS[p.cat], wc = p.cat === 'wc';
    const html = p.span ? `<div class="bpin${p.ll ? ' ll' : ''}"><div class="pin" style="width:30px;height:30px;background:${c.c};font-size:16px">${c.g}</div><span>${esc(p.name)}</span></div>`
      : `<div class="pin" style="width:${wc ? 30 : 28}px;height:28px;border-radius:${wc ? 8 : 14}px;background:${c.c};font-size:${wc ? 11 : 15}px">${p.icon || c.g}</div>`;
    p._mk = L.marker([p.la, p.lo], { icon: L.divIcon({ className: '', html, iconSize: p.span ? [30, 30] : [wc ? 30 : 28, 28], iconAnchor: p.span ? [15, 15] : [14, 14] }), title: p.name, zIndexOffset: p.span ? 900 : 500 })
      .on('click', () => openPlace(p));
    if (wc) p._mk.addTo(L_wc); else if (p.span) p._mk.addTo(L_bridges);
  });
  L_bridges.addTo(map);
  refreshPlaceLayer();
  L_places.addTo(map);
  // neighborhoods: their own pane that ignores taps; a tap inside one is found from the map click (so stations and pins still get their taps)
  const hp = map.createPane('hoods'); hp.style.zIndex = 410; hp.style.pointerEvents = 'none';
  const hr = L.svg({ pane: 'hoods' });
  L_hoods = L.layerGroup(); L_hlabels = L.layerGroup();
  HOODS.forEach(h => {
    h._poly = L.polygon(h.r, { renderer: hr, pane: 'hoods', interactive: false }).addTo(L_hoods);
    L.marker(labelPt(h), { interactive: false, icon: L.divIcon({ className: 'hlabel', html: `<span>${esc(h.n)}</span>`, iconSize: [0, 0] }) }).addTo(L_hlabels);
  });
  styleHoods();
  map.on('click', e => {
    if (!map.hasLayer(L_hoods)) return;
    const h = HOODS.find(h => h.r.some(r => inPoly(e.latlng.lat, e.latlng.lng, r)));
    if (h) openHood(h); else if (selHood) { selHood = null; styleHoods(); }
  });
  map.on('zoomend', hoodLabels);
  L.marker([HOTEL.la, HOTEL.lo], { icon: L.divIcon({ className: '', html: '<div class="hotel" style="width:30px;height:30px">H</div>', iconSize: [30, 30], iconAnchor: [15, 15] }), zIndexOffset: 1000, title: 'Hotel' })
    .on('click', () => { clearInterval(sheetTimer); sheet(`<div class="sh-top"><h2>Hotel</h2><button class="x" aria-label="Close">×</button></div><div class="sub">132 W 47th St, between 6th and 7th Aves (south side of the street)</div><div class="btns">${dirBtns(HOTEL.la, HOTEL.lo, '132 W 47th St')}</div>${nearList(nearestStations(HOTEL.la, HOTEL.lo, 3))}`); }).addTo(map);
  L.marker([FAMILY.la, FAMILY.lo], { icon: L.divIcon({ className: '', html: '<div class="hotel fampin" style="width:30px;height:30px">🏠</div>', iconSize: [30, 30], iconAnchor: [15, 15] }), zIndexOffset: 1000, title: FAMILY.name })
    .on('click', openFamily).addTo(map);
  const zoomStations = () => { const on = $('[data-layer="lines"]').getAttribute('aria-pressed') === 'true'; (map.getZoom() < 12 || !on) ? map.removeLayer(L_st) : map.addLayer(L_st); };
  map.on('zoomend', zoomStations);
  $$('[data-layer]').forEach(b => b.addEventListener('click', () => {
    const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', on); const k = b.dataset.layer;
    if (k === 'lines') { on ? map.addLayer(L_lines) : map.removeLayer(L_lines); zoomStations(); }
    if (k === 'bus') [L_bus, L_busst].forEach(l => on ? map.addLayer(l) : map.removeLayer(l));
    if (k === 'places') on ? map.addLayer(L_places) : map.removeLayer(L_places);
    if (k === 'wc') on ? map.addLayer(L_wc) : map.removeLayer(L_wc);
    if (k === 'bridges') on ? map.addLayer(L_bridges) : map.removeLayer(L_bridges);
    if (k === 'hoods') { on ? map.addLayer(L_hoods) : (map.removeLayer(L_hoods), selHood = null, styleHoods()); hoodLabels(); if (on) toast('Neighborhoods outlined. Tap inside one for what it is known for.', 2600); }
  }));
  $('#lg').innerHTML = 'Tap a station for live times · <b style="color:#111;background:#ff6319;border-radius:3px;padding:0 3px">H</b> hotel · 🏠 family';
}

/* ---------- location ---------- */
let watchId = null, watchPaused = false;
const startWatch = () => { if (watchId == null && 'geolocation' in navigator) watchId = navigator.geolocation.watchPosition(drawMe, () => {}, { enableHighAccuracy: true, maximumAge: 15000 }); };
// GPS tracking stops while the app is in the background (saves battery) and resumes when it's back on screen
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden' && watchId != null) { navigator.geolocation.clearWatch(watchId); watchId = null; watchPaused = true; }
  else if (document.visibilityState === 'visible' && watchPaused) { watchPaused = false; startWatch(); }
});
function drawMe(pos) {
  me = [pos.coords.latitude, pos.coords.longitude];
  if (L_me) map.removeLayer(L_me);
  L_me = L.layerGroup([L.circle(me, { radius: Math.min(pos.coords.accuracy, 300), color: '#1a73e8', weight: 1, fillOpacity: .12, interactive: false }), L.circleMarker(me, { radius: 8, color: '#fff', weight: 3, fillColor: '#1a73e8', fillOpacity: 1 })]).addTo(map);
}
function locate(then) {
  if (!('geolocation' in navigator)) { toast("Location isn't available in this browser."); then && then(null); return; }
  navigator.geolocation.getCurrentPosition(pos => {
    drawMe(pos); renderChips(); renderPlaces();
    startWatch();
    suggestPin(); then && then(me);
  }, err => { toast(err.code === 1 ? 'Location permission is off. Turn it on for this site in your phone settings.' : "Couldn't get your location. Try again in a moment.", 7000); then && then(null); },
  { enableHighAccuracy: true, timeout: 12000, maximumAge: 20000 });
}
function suggestPin() {
  if (!me) return; const n = nearestStations(me[0], me[1], 1)[0];
  if (n && n.d < 120 && pinned() !== n.s && !suggestPin.done) { suggestPin.done = true; toast(`You're at ${n.s.n}. Tap the station and press "I'm here" for live trains.`, 6000); }
}
$('#locate').addEventListener('click', () => locate(p => p && map.flyTo(me, 15, { duration: .6 })));
$('#near').addEventListener('click', () => locate(p => {
  if (!p) return; map.flyTo(me, 16, { duration: .6 }); clearInterval(sheetTimer); sheetStation = null;
  const np = P.filter(x => x.cat !== 'wc').map(x => ({ p: x, d: dist(me[0], me[1], x.la, x.lo) })).sort((a, b) => a.d - b.d).slice(0, 4);
  const wc = P.filter(x => x.cat === 'wc').map(x => ({ p: x, d: dist(me[0], me[1], x.la, x.lo) })).sort((a, b) => a.d - b.d)[0];
  sheet(`<div class="sh-top"><h2>Near you</h2><button class="x" aria-label="Close">×</button></div>${nearList(nearestStations(me[0], me[1], 3))}
  <h3 style="font-size:16px;margin-top:12px">Closest picks</h3>${np.map(o => `<div class="dep"><div class="pin" style="width:24px;height:24px;background:${CATS[o.p.cat].c}">${o.p.icon || CATS[o.p.cat].g}</div><div><b>${esc(o.p.name)}</b> · ${(o.d / 1609).toFixed(1)} mi<br><button class="btn alt sm" style="margin-top:6px" data-go="${o.p.id}">Get there</button></div></div>`).join('')}
  ${wc ? `<h3 style="font-size:16px;margin-top:12px">Nearest good restroom</h3><div class="dep"><div class="pin" style="width:30px;height:24px;border-radius:8px;background:#5b626b;font-size:11px">WC</div><div><b>${esc(wc.p.name)}</b> · ${walkMin(wc.d)} min walk${wc.p.ct === 'yes' ? ' · changing table' : ''}<br><button class="btn alt sm" style="margin-top:6px" data-show="${wc.p.id}">Show</button></div></div>` : ''}`);
}));
$('#day').addEventListener('change', () => { closeSheet(); renderPin(); toast('Showing ' + schedCtx().label, 2500); });

/* ---------- offline trip planner (subway, up to one transfer) ---------- */
let manhattan = null;
function inPoly(la, lo, ring) { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [ya, xa] = ring[i], [yb, xb] = ring[j]; if (((ya > la) !== (yb > la)) && (lo < (xb - xa) * (la - ya) / (yb - ya) + xa)) c = !c; } return c; }
const isManhattan = (la, lo) => (manhattan || (manhattan = D.boroughs.find(b => b.n === 'Manhattan'))).r.some(r => inPoly(la, lo, r));
function period(ctx) { // Dec 25 runs a Sunday schedule; nights share one pattern set
  if (ctx.min >= 21 * 60 + 30 || ctx.min < 6 * 60) return 'wn';
  return ['20261225', '20261226', '20261227'].includes(ctx.day) ? 'we' : 'wd';
}
function plan(origin, dest) {
  const ctx = schedCtx(), per = period(ctx);
  const pats = Object.entries(D.patterns).filter(([k]) => k.endsWith('|' + per)).map(([k, seq]) => { const [r, d] = k.split('|'); const ix = {}; seq.forEach((x, i) => { if (!(x[0] in ix)) ix[x[0]] = i; }); return { r, d, seq, ix }; });
  const walkO = nearestStations(origin.la, origin.lo, 6).filter(o => o.d < 1300);
  const targets = {}; nearestStations(dest.la, dest.lo, 8).filter(o => o.d < 1100).forEach(o => o.s.ids.forEach(id => { targets[id] = { w: walkMin(o.d), s: o.s }; }));
  const directWalk = walkMin(dist(origin.la, origin.lo, dest.la, dest.lo));
  const opts = [];
  for (const o of walkO) {
    for (let q = 0; q < o.s.ids.length; q++) {
    const id = o.s.ids[q], cc = (o.s.c && o.s.c[q]) || [o.s.la, o.s.lo];
    const wO = walkMin(dist(origin.la, origin.lo, cc[0], cc[1])), tAt = ctx.min + wO;
    for (const P1 of pats) {
      const i = P1.ix[id]; if (i == null) continue;
      // wait from schedule at this station for this route+dir
      const key = Object.keys(o.s.s).find(k => k.startsWith(P1.r + '|' + P1.d + '|')); if (!key) continue;
      const nx = nextDeps(o.s.s[key], { ...ctx, min: tAt }).nx; if (!nx.length || nx[0] - tAt > 40) continue;
      const wait = nx[0] - tAt, hs = key.split('|')[2];
      for (let j = i + 1; j < P1.seq.length; j++) {
        const sid = P1.seq[j][0], ride1 = P1.seq[j][1] - P1.seq[i][1];
        if (targets[sid]) opts.push({ tot: wO + wait + ride1 + targets[sid].w, legs: [{ from: o.s, walk: wO, r: P1.r, d: P1.d, hs, dep: nx[0], ride: ride1, stops: j - i, to: sid }], end: targets[sid] });
        // transfers at sid
        const xs = { [sid]: 3, ...(D.transfers[sid] || {}) };
        for (const [x2, xt] of Object.entries(xs)) for (const P2 of pats) {
          if (P2.r === P1.r || baseRoute(P2.r) === baseRoute(P1.r)) continue;
          const m = P2.ix[x2]; if (m == null) continue;
          for (let n = m + 1; n < P2.seq.length; n++) {
            const t2 = P2.seq[n][0]; if (!targets[t2]) continue;
            const ride2 = P2.seq[n][1] - P2.seq[m][1], w2 = per === 'wd' ? 4 : 6;
            const tot = wO + wait + ride1 + xt + w2 + ride2 + targets[t2].w;
            const xs2 = idx[x2]; const k2 = xs2 && Object.keys(xs2.s).find(k => k.startsWith(P2.r + '|' + P2.d + '|'));
            opts.push({ tot, legs: [{ from: o.s, walk: wO, r: P1.r, d: P1.d, hs, dep: nx[0], ride: ride1, stops: j - i, to: sid }, { from: xs2, xfer: xt, wait: w2, r: P2.r, d: P2.d, hs: k2 ? k2.split('|')[2] : '', ride: ride2, stops: n - m, to: t2 }], end: targets[t2] });
            break;
          }
        }
      }
    }
    }
  }
  // rank with walking weighted a bit heavier (toddler in a carrier, rain)
  const score = o => o.tot + 0.5 * (o.legs[0].walk + o.end.w) + (o.legs.length - 1) * 3;
  opts.sort((a, b) => score(a) - score(b));
  const best = opts[0]; const alt = best ? opts.find(o => o.legs[0].r !== best.legs[0].r && o.tot < best.tot + 15) : null;
  return { best, alt, directWalk, ctx };
}
function legDir(leg) { if (!leg.from || !isManhattan(leg.from.la, leg.from.lo)) return ''; return leg.d === 'N' ? 'Uptown' : 'Downtown'; }
function tripHTML(res, dest, fromLabel) {
  const { best, alt, directWalk, ctx } = res;
  if (directWalk <= 20 && (!best || directWalk <= best.tot + 5)) return `<p class="big2">Walk it: about ${directWalk} min</p><p class="sub">Faster than the subway from ${esc(fromLabel)}.</p>`;
  if (!best) return `<p>No good subway option found from ${esc(fromLabel)} right now. Use Google Maps, or a taxi with the Address card.</p>`;
  const step = (t, w, h, line) => `<li><div class="row"><b>${t}</b>${line ? bullet(line, 24) : ''}</div><div><b>${w}</b></div>${h ? `<div class="sub" style="margin:2px 0 0">${h}</div>` : ''}</li>`;
  let t = ctx.min, out = [];
  best.legs.forEach((lg, k) => {
    const dir = legDir(lg);
    if (k === 0) { out.push(step(fmt(t), `Walk ${lg.walk} min to ${esc(lg.from.n)}`, '', '')); t = lg.dep; }
    else { t += lg.xfer; out.push(step(fmt(t), `Transfer to the ${esc(baseRoute(lg.r))}`, `Follow signs for the ${esc(baseRoute(lg.r))}${dir ? ' · ' + dir : ''} platform.`, '')); t += lg.wait; } // same wait the planner used, so the steps add up to the arrival time
    const toN = idx[lg.to] ? idx[lg.to].n : lg.to;
    out.push(step(fmt(t), `Take the ${esc(baseRoute(lg.r))} ${dir ? `<span class="tag t-both">${dir}</span> ` : ''}toward ${esc(lg.hs)}`, `${lg.stops} stop${lg.stops > 1 ? 's' : ''}, about ${lg.ride} min. Get off at <b>${esc(toN)}</b>.`, lg.r));
    t += lg.ride;
  });
  out.push(step(fmt(t), `Walk ${best.end.w} min to ${esc(dest.name)}`, '', '')); // like the other steps: when you start it
  const first = best.legs[0];
  return `<div class="row"><span class="big2">${fmt(ctx.min + best.tot)}</span><span class="sub" style="margin:0">arrive, about ${best.tot} min</span></div>
    <div id="tripLive" class="sub"></div>
    <ol class="trip">${out.join('')}</ol>
    ${alt ? `<p class="sub">Also works: ${alt.legs.map(l => bullet(l.r, 20)).join(' ')} from ${esc(alt.legs[0].from.n)}, about ${alt.tot} min.</p>` : ''}
    <div class="btns"><button class="btn acc" data-pin="${D.stations.indexOf(first.from)}">Pin ${esc(first.from.n)}</button></div>`;
}
async function tripTo(dest) {
  clearInterval(sheetTimer); sheetStation = null;
  const draw = (origin, label) => {
    const res = plan(origin, dest);
    sheet(`<div class="sh-top"><h2>To ${esc(dest.name)}</h2><button class="x" aria-label="Close">×</button></div><div class="sub">From ${esc(label)} · ${esc(res.ctx.label)}</div>${tripHTML(res, dest, label)}<div class="btns">${dirBtns(dest.la, dest.lo, dest.name)}</div><p class="note">Planned from the MTA timetable; checks live times for the first train when online. Google Maps adds walking turns and live re-routing.</p>`);
    if (res.best && online) liveFor(res.best.legs[0].from).then(v => {
      const el = $('#tripLive'); if (!el || !v || v.kind !== 'subway') return;
      const lg = res.best.legs[0]; const g = groupLive(lg.from, v).find(o => baseRoute(o.r) === baseRoute(lg.r) && o.h === lg.hs) || groupLive(lg.from, v).find(o => baseRoute(o.r) === baseRoute(lg.r));
      if (g && g.m.length) el.innerHTML = `<span class="live">LIVE</span> next ${bullet(lg.r, 20)} at ${esc(lg.from.n)}: <b>${g.m.slice(0, 3).map(minsTxt).join(', ')}</b>`;
    });
    if (map) { if (L_route) map.removeLayer(L_route); L_route = L.layerGroup([L.polyline([[origin.la, origin.lo], [dest.la, dest.lo]], { color: '#ff6319', weight: 3, dashArray: '4 8', interactive: false })]).addTo(map); map.fitBounds([[origin.la, origin.lo], [dest.la, dest.lo]], { padding: [60, 60], maxZoom: 15 }); }
  };
  sheet(`<div class="sh-top"><h2>To ${esc(dest.name)}</h2><button class="x" aria-label="Close">×</button></div><p class="sub">Finding you…</p>`);
  locate(p => {
    if (p) return draw({ la: p[0], lo: p[1] }, 'your location');
    if (dest.name !== 'Hotel') return draw(HOTEL, 'the hotel');
    sheet(`<div class="sh-top"><h2>Back to the hotel</h2><button class="x" aria-label="Close">×</button></div><p>I need your location to plan this. Turn on location for this site, or use one of these:</p><div class="btns">${dirBtns(HOTEL.la, HOTEL.lo, '132 W 47th St')}<button class="btn alt" id="cardbtn2">Address card for a taxi</button></div>`);
    const b = $('#cardbtn2'); if (b) b.onclick = () => modal(cardHTML());
  });
}
$('#home').addEventListener('click', () => tripTo({ la: HOTEL.la, lo: HOTEL.lo, name: 'Hotel' }));

/* ---------- airport plan ---------- */
function buildLand() { const opts = []; for (let m = 15 * 60; m <= 21 * 60; m += 15) opts.push(m); opts.splice(opts.indexOf(945) + 1, 0, 947); $('#land').innerHTML = opts.map(m => `<option value="${m}"${m === 947 ? ' selected' : ''}>${fmt(m)}${m === 947 ? ' (scheduled)' : ''}</option>`).join(''); }
buildLand();
const firstAfter = (list, t, i) => list.find(x => x[i] != null && x[i] >= t);
function airPlan() {
  if (!D) return; const term = $('#term').value, buf = +$('#buf').value, land = +$('#land').value; const Q = D.plan.q70, LG = D.plan.legs;
  let t = land + buf; const steps = []; const curb = t; const bi = term === 'C' ? 0 : 1;
  steps.push({ t: land, w: 'Land at LaGuardia', h: 'Scheduled 3:47 PM arrival. Deplane, use the restroom, collect bags.' });
  if (term === 'A') { steps.push({ t: curb, w: 'Free airport shuttle to Terminal B', h: "The Q70 doesn't stop at Terminal A. Follow signs for the terminal shuttle bus; it's free and runs around the clock. Allow about 15 min." }); t = curb + 15; }
  steps.push({ t, w: `Walk to the Q70 stop at Terminal ${term === 'C' ? 'C' : 'B'}`, h: 'Follow signs for Public Transit / Buses on the arrivals level. Look for the blue LaGuardia Link Q70 bus. The live box shows the next buses.' });
  t += 5; const bus = firstAfter(Q, t, bi); if (!bus) { $('#eta').innerHTML = '<p>No Q70 trips found for that time.</p>'; $('#steps').innerHTML = ''; return; }
  const nextB = Q.filter(x => x[bi] != null && x[bi] > bus[bi]).slice(0, 2).map(x => fmt(x[bi])).join(', ');
  steps.push({ t: bus[bi], w: 'Board the Q70 LaGuardia Link (free)', h: `Board at any door; there are luggage racks. Next buses after this one: ${nextB}.`, line: 'Q70+' });
  steps.push({ t: bus[2], w: 'Get off at Roosevelt Av / 74 St (Jackson Heights)', h: 'First stop after the airport, nonstop. You are right at the Jackson Hts–Roosevelt Av / 74 St–Broadway station.' });
  const tr = LG.FM.filter(x => x[0] >= bus[2] + 7).slice(0, 4).sort((a, b) => a[1] - b[1])[0];
  if (!tr) { $('#eta').innerHTML = '<p>No F or M train found after that bus. Use the 7 train backup below or Google Maps.</p>'; $('#steps').innerHTML = ''; return; }
  steps.push({ t: bus[2] + 1, w: 'Enter the station and tap in', h: 'Each adult taps their own card or phone ($3); your toddler rides free. Use the wide gate with the carrier. Follow signs DOWN to the E F M R trains (not up to the 7). Go to the Manhattan-bound platform.' });
  steps.push({ t: tr[0], w: `Take the Manhattan-bound ${tr[2]} train`, h: `Both F and M stop at 47–50 Sts–Rockefeller Ctr; F is faster. Don't take the R (it goes another way). About ${tr[1] - tr[0]} min.`, line: tr[2] });
  steps.push({ t: tr[1], w: 'Get off at 47–50 Sts–Rockefeller Ctr', h: 'Exit toward 47 St / 6 Av at the south end of the platform, to avoid the tree crowds at 48th–50th.' });
  steps.push({ t: tr[1] + 5, w: 'Walk to 132 W 47th St', h: 'Head west on 47th St from 6th Ave. The hotel is about a third of the block toward 7th Ave, on the left (south) side. About 3–5 min.', hotel: true });
  const eta = tr[1] + 5, tot = eta - land;
  $('#eta').innerHTML = `<div style="font-weight:700">Estimated arrival at the hotel</div><div class="big">${fmt(eta)}</div><p>${Math.floor(tot / 60)} hr ${tot % 60} min after landing · 1 bus + 1 train · $6 for two adults</p><p style="font-weight:500;font-size:14px;margin-top:8px">Planned from the MTA's published schedule for Tue Dec 22. Rush-hour traffic leaving the airport can add 10–20 min.</p>`;
  $('#steps').innerHTML = steps.map(s => `<li><div class="row"><span class="st-time">${fmt(s.t)}</span>${s.line ? bullet(s.line) : ''}${s.hotel ? '<span class="hotel" style="width:26px;height:26px">H</span>' : ''}</div><div class="st-what">${esc(s.w)}</div><div class="st-how">${esc(s.h)}</div></li>`).join('');
  const e = LG.E.find(x => x[0] >= bus[2] + 7), s7 = LG['7'].find(x => x[0] >= bus[2] + 6);
  if (e) $('#altE').textContent = `With this bus: E at ${fmt(e[0])}, at 7 Av ${fmt(e[1])}, hotel about ${fmt(e[1] + 8)}.`;
  if (s7) $('#alt7').textContent = `With this bus: 7 at ${fmt(s7[0])}, at Times Sq ${fmt(s7[1])}, hotel about ${fmt(s7[1] + 9)}.`;
  $('#planmeta').textContent = 'Schedule source: ' + D.feed + '.';
  q70Live();
}
async function q70Live() {
  const term = $('#term').value, box = $('#q70live'); const sid = Q70_STOPS[term === 'C' ? 'C' : 'B'];
  if (!online) { box.hidden = true; return; }
  const s = idx[sid]; if (!s) return;
  delete liveCache[s.ids.join(',')];
  const v = await liveFor(s);
  if (!v) { box.hidden = true; return; }
  box.hidden = false;
  if (v.kind === 'nokey') { box.innerHTML = '<b>Live Q70 times</b><p class="sm" style="margin:4px 0 0">Add the free MTA Bus Time key in Cloudflare to see live buses here (see README).</p>'; return; }
  const g = groupLive(s, v).filter(o => /q70/i.test(o.r) || /laguardia/i.test(o.h));
  const m = g.flatMap(o => o.m).sort((a, b) => a - b).slice(0, 3);
  box.innerHTML = `<div class="row"><span class="live">LIVE</span><b>Q70 at Terminal ${term === 'C' ? 'C' : 'B'}</b></div><div class="row" style="margin-top:4px"><span class="mins">${m.length ? minsTxt(m[0]) : 'No buses reported'}</span><span class="times">${m.slice(1).map(x => `<span>${x} min</span>`).join('')}</span></div>`;
}
['#term', '#buf', '#land'].forEach(s => $(s).addEventListener('change', airPlan));
$('#pinq70').addEventListener('click', () => { const s = idx[Q70_STOPS[$('#term').value === 'C' ? 'C' : 'B']]; if (s) { setPin(s); toast('Pinned the Q70 stop. Live buses show in the top bar.'); } });
$('#showroute').addEventListener('click', () => setTimeout(() => {
  if (!map) return; if (L_route) map.removeLayer(L_route);
  L_route = L.layerGroup(D.shapes.filter(s => s.r === 'Q70+' || s.r === 'F').map(s => L.polyline(s.p, { color: '#ff6319', weight: 9, opacity: .35, interactive: false }))).addTo(map);
  map.fitBounds([[40.7728, -73.8645], [HOTEL.la, HOTEL.lo]], { padding: [40, 40] }); toast('Highlighted: Q70 bus and the F/M line to Rockefeller Center', 3500);
}, 150));

/* ---------- online / offline ---------- */
function setOnline(v) { online = v; $('#offline').style.display = v ? 'none' : 'block'; setHH(); if (v) { loadAlerts(); renderPin(); } }
addEventListener('online', () => setOnline(true)); addEventListener('offline', () => setOnline(false));

/* ---------- boot ---------- */
async function boot() {
  route(); renderChips(); renderPlaces();
  let data = null;
  try { const r = await fetch('transit.json'); data = await r.json(); } catch { $('#lg').textContent = "Couldn't load transit data. Reconnect and reload."; return; }
  D = data; D.stations.forEach(s => s.ids.forEach(id => { idx[id] = s; }));
  const n = nyNow();
  $('#day').innerHTML = `<option value="auto">${D.dates.includes(n.ymd) ? "Today's times" : 'Times: auto'}</option>` + D.dates.map(d => `<option value="${d}">${DAYN[d]}</option>`).join('');
  $$('.lines[data-r]').forEach(el => el.innerHTML = el.dataset.r.split(' ').map(r => bullet(r)).join(''));
  $('#feedmeta').textContent = 'Schedule data: ' + D.feed + '.';
  initMap(); airPlan(); renderPlaces(); setOnline(navigator.onLine); route();
  setInterval(() => { if (document.visibilityState === 'visible') { loadAlerts(); } }, 120000);
  setInterval(() => { if (document.visibilityState === 'visible' && pinned()) { liveCache[pinned().ids.join(',')] = null; renderPin(); } }, 30000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { renderPin(); if ($('#v-airport').classList.contains('on')) q70Live(); } });
}
boot();
if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
})();
