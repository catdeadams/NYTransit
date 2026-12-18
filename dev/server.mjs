// Local dev server: serves the app from the repo root on http://localhost:8800 and answers /api/* with
// the real handlers, but with fetch() mocked so subway/bus/alerts return fake but realistic data.
// No MTA keys needed. Tiles (/tiles/*) are not proxied here, so the map shows the offline land outline.
// Run: cd dev && npm install && npm start
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import GtfsRealtimeBindings from 'gtfs-realtime-bindings';
import { fileURLToPath } from 'node:url';
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const sub=await import('../functions/api/subway.js'), bus=await import('../functions/api/bus.js'), al=await import('../functions/api/alerts.js');
const T=GtfsRealtimeBindings.transit_realtime; const D=JSON.parse(fs.readFileSync(ROOT+'/transit.json'));
const FEED={'1':'gtfs','2':'gtfs','3':'gtfs','4':'gtfs','5':'gtfs','6':'gtfs','6X':'gtfs','7':'gtfs','7X':'gtfs','GS':'gtfs','A':'gtfs-ace','C':'gtfs-ace','E':'gtfs-ace','H':'gtfs-ace','FS':'gtfs-ace','B':'gtfs-bdfm','D':'gtfs-bdfm','F':'gtfs-bdfm','FX':'gtfs-bdfm','M':'gtfs-bdfm','G':'gtfs-g','J':'gtfs-jz','Z':'gtfs-jz','L':'gtfs-l','N':'gtfs-nqrw','Q':'gtfs-nqrw','R':'gtfs-nqrw','W':'gtfs-nqrw','SI':'gtfs-si'};
function feedFor(f){const now=Math.floor(Date.now()/1000);const ent=[];let n=0;
 for(const s of D.stations){ if(s.bus) continue; for(const k of Object.keys(s.s)){const [r,d]=k.split('|'); if(FEED[r]!==f||/X$/.test(r)) continue;
   for(const id of s.ids){ for(const off of [2,8,15]) ent.push({id:String(n++),tripUpdate:{trip:{tripId:'t'+n,routeId:r},stopTimeUpdate:[{stopId:id+d,arrival:{time:now+off*60+(r.charCodeAt(0)%3)*60}}]}}); } } }
 return T.FeedMessage.encode(T.FeedMessage.create({header:{gtfsRealtimeVersion:'1.0',timestamp:now},entity:ent})).finish();}
globalThis.fetch=async(u)=>{u=String(u);
 if(u.includes('nyct%2F')){const f=u.split('nyct%2F')[1]; return new Response(feedFor(f));}
 if(u.includes('all-alerts')) return new Response(JSON.stringify({entity:[{id:'a1',alert:{informed_entity:[{route_id:'F'}],header_text:{translation:[{text:'F trains are running with delays in both directions while crews address a signal problem.',language:'en'}]},'transit_realtime.mercury_alert':{alert_type:'Delays'}}},{id:'a2',alert:{informed_entity:[{route_id:'Q70+'}],header_text:{translation:[{text:'Q70 buses detoured at Terminal C.',language:'en'}]},'transit_realtime.mercury_alert':{alert_type:'Planned - Detour'}}}]}));
 if(u.includes('stop-monitoring')){const t=k=>new Date(Date.now()+k*60000).toISOString();return new Response(JSON.stringify({Siri:{ServiceDelivery:{StopMonitoringDelivery:[{MonitoredStopVisit:[3,11,19].map(k=>({MonitoredVehicleJourney:{PublishedLineName:['Q70-SBS'],DestinationName:['LTD ROOSEVELT AV-74 ST'],MonitoredCall:{ExpectedArrivalTime:t(k),ArrivalProximityText:k+' min'}}}))}]}}}));}
 return new Response('no',{status:404});};
const types={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webmanifest':'application/manifest+json'};
http.createServer(async(req,res)=>{const u=new URL(req.url,'http://localhost');
 if(u.pathname.startsWith('/api/')){const mod={'/api/subway':sub,'/api/bus':bus,'/api/alerts':al}[u.pathname]; if(!mod){res.writeHead(404);return res.end();}
   const r=await mod.onRequestGet({request:new Request('http://localhost'+req.url),env:{MTA_BUS_KEY:process.env.NOKEY?'':'k'}}); res.writeHead(r.status,{'content-type':'application/json'}); return res.end(await r.text());}
 let p=path.join(ROOT,u.pathname==='/'?'index.html':u.pathname); if(!fs.existsSync(p)){res.writeHead(404);return res.end();}
 res.writeHead(200,{'content-type':types[path.extname(p)]||'application/octet-stream'}); fs.createReadStream(p).pipe(res);
}).listen(8800,()=>console.log('up'));
