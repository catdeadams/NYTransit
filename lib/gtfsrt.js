// Minimal GTFS-realtime protobuf reader, just enough for subway arrival times.
// Reads FeedMessage -> FeedEntity -> TripUpdate -> (TripDescriptor.route_id, StopTimeUpdate.stop_id/arrival/departure).
// Unknown fields (including the MTA's NYCT extensions) are skipped, so no protobuf library is needed.

class Reader {
  constructor(buf, start = 0, end = buf.length) { this.b = buf; this.p = start; this.e = end; }
  more() { return this.p < this.e; }
  varint() {
    let lo = 0, shift = 0, b;
    // first 28 bits with fast bit ops
    do { b = this.b[this.p++]; lo |= (b & 0x7f) << shift; shift += 7; } while (b & 0x80 && shift < 28);
    lo >>>= 0;
    if (!(b & 0x80)) return lo;
    let hi = 0, mul = 2 ** 28;
    do { b = this.b[this.p++]; hi += (b & 0x7f) * mul; mul *= 128; } while (b & 0x80);
    return lo + hi;
  }
  skip(wire) {
    if (wire === 0) this.varint();
    else if (wire === 1) this.p += 8;
    else if (wire === 2) { const n = this.varint(); this.p += n; }
    else if (wire === 5) this.p += 4;
    else throw new Error('bad wire type ' + wire);
  }
  sub() { const n = this.varint(); const r = new Reader(this.b, this.p, this.p + n); this.p += n; return r; }
  str() { const n = this.varint(); const s = dec.decode(this.b.subarray(this.p, this.p + n)); this.p += n; return s; }
}
const dec = new TextDecoder();

function readTime(r) { // StopTimeEvent: field 2 = time (int64)
  let t = 0;
  while (r.more()) { const k = r.varint(), f = k >>> 3, w = k & 7; if (f === 2 && w === 0) t = r.varint(); else r.skip(w); }
  return t;
}

/**
 * Decode a GTFS-rt feed and return arrivals at the given parent stations.
 * @param {Uint8Array} buf
 * @param {Set<string>} parents parent stop ids like "D15"
 * @param {number} from epoch seconds lower bound
 * @param {number} to epoch seconds upper bound
 * @returns {{ts:number, arrivals:Array<{s:string,r:string,d:string,t:number}>}}
 */
export function arrivalsFromFeed(buf, parents, from, to) {
  const out = []; let ts = 0;
  const msg = new Reader(buf);
  while (msg.more()) {
    const k = msg.varint(), f = k >>> 3, w = k & 7;
    if (f === 1 && w === 2) { // header
      const h = msg.sub();
      while (h.more()) { const hk = h.varint(); if ((hk >>> 3) === 3 && (hk & 7) === 0) ts = h.varint(); else h.skip(hk & 7); }
    } else if (f === 2 && w === 2) { // entity
      const ent = msg.sub();
      while (ent.more()) {
        const ek = ent.varint();
        if ((ek >>> 3) === 3 && (ek & 7) === 2) readTripUpdate(ent.sub(), parents, from, to, out);
        else ent.skip(ek & 7);
      }
    } else msg.skip(w);
  }
  return { ts, arrivals: out };
}

function readTripUpdate(tu, parents, from, to, out) {
  let route = '';
  const hits = [];
  while (tu.more()) {
    const k = tu.varint(), f = k >>> 3, w = k & 7;
    if (f === 1 && w === 2) { // TripDescriptor
      const td = tu.sub();
      while (td.more()) { const tk = td.varint(); if ((tk >>> 3) === 5 && (tk & 7) === 2) route = td.str(); else td.skip(tk & 7); }
    } else if (f === 2 && w === 2) { // StopTimeUpdate
      const su = tu.sub();
      let stop = '', arr = 0, dep = 0;
      while (su.more()) {
        const sk = su.varint(), sf = sk >>> 3, sw = sk & 7;
        if (sf === 4 && sw === 2) stop = su.str();
        else if (sf === 2 && sw === 2) arr = readTime(su.sub());
        else if (sf === 3 && sw === 2) dep = readTime(su.sub());
        else su.skip(sw);
      }
      const parent = stop.slice(0, -1), dir = stop.slice(-1);
      const t = dep || arr;
      if (t && t >= from && t <= to && parents.has(parent) && (dir === 'N' || dir === 'S')) hits.push({ s: parent, d: dir, t });
    } else tu.skip(w);
  }
  for (const h of hits) out.push({ s: h.s, r: route, d: h.d, t: h.t });
}
