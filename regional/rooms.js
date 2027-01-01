import { createHash } from 'node:crypto';
import { WebSocket } from 'ws';

const valid = x => typeof x === 'string' && /^[a-f0-9]{24}$/.test(x);
const seq = x => Number.isSafeInteger(x) && x >= 0;
const visibleMs = 15000, reservedMs = 30000, cacheMs = 1350;
const hostTimeout = 5100, candidateTimeout = 3200;
const address = (room, id, key) =>
  createHash('sha256').update(room + '|' + id + '|' + key).digest('hex').slice(0, 32);

export function check(ok, status = 400) {
  if (!ok) throw Object.assign(new Error('Invalid request'), { status });
}
function identity({ room, id, key }) {
  check(valid(room) && valid(key) && (id === 'lead' || valid(id)));
  return address(room, id, key);
}
function update({ packet, version }) {
  check((version === 12 || version === undefined) && seq(packet?.n) && packet.n > 0);
  delete packet._edge;
  delete packet.depart;
  delete packet.handoff;
  delete packet.granted;
}
function subscriptions(id, take, previous) {
  const lead = id === 'lead';
  check(Array.isArray(take) && take.length <= (lead ? 11 : 1));
  const next = new Map();
  for (const t of take) {
    check(Array.isArray(t) && t.length === 3);
    const [uid, address, n] = t;
    check((lead ? valid(uid) : uid === 'lead') && !next.has(uid) &&
      typeof address === 'string' && /^[a-f0-9]{32}$/.test(address) && seq(n));
    const old = previous?.get(uid);
    next.set(uid, { address, sent: old?.address === address ? Math.max(n, old.sent) : n });
  }
  return next;
}
function limit(seat, now) {
  if (now - seat.tick >= 1000) { seat.tick = now; seat.count = 0; }
  check(++seat.count <= 120, 429);
}
function visible(seat, now) {
  return seat && now - seat.seen < visibleMs;
}
function recent(seat, sub, now) {
  return visible(seat, now) && seat.address === sub.address &&
    seat.latest && now - seat.latest.at <= cacheMs && seat.latest.packet.n > sub.sent;
}
function push(from, to, now) {
  const s = to.conn;
  const sub = s?.subs.get(from.id);
  if (!sub || !recent(from, sub, now) || s.socket.readyState !== WebSocket.OPEN) return;
  if (s.socket.bufferedAmount > 65536) {
    s.socket.terminate();
    return;
  }
  s.socket.send(from.latest.wire);
  sub.sent = from.latest.packet.n;
}

// All writes for one region execute synchronously on its single event loop.
// Admission and signalling stay separate from compact WS/fast snapshots.
export function createRooms({ pop, maxRooms = 128, clock = () => performance.now() }) {
  const rooms = new Map();
  function clearChannel(seat) {
    seat.conn?.socket.terminate();
    seat.conn = null;
    seat.latest = null;
    for (const waiter of seat.waiters) waiter.finish([]);
  }
  function remove(room, seat) {
    room.delete(seat.id);
    clearChannel(seat);
  }
  // Record the secret-bound seat addresses actually present in the host's
  // world. Rejoining under a departed player's public id cannot win a vote.
  function roster(room, packet, now) {
    const known = new Map();
    if (!valid(packet.host) || !Array.isArray(packet.a)) return known;
    for (const row of packet.a) {
      const id = row?.[0], guest = room.get(id);
      if (valid(id) && visible(guest, now)) known.set(id, guest.address);
    }
    return known;
  }
  // This function and link() have no await points. Grant, credential rotation,
  // old socket invalidation and redaction run as one event-loop transaction.
  function elect(room, lead, guest, message, now) {
    const { claim, packet, version } = message;
    if (!lead || version !== 12 || !valid(claim) || claim === message.key ||
        !valid(packet.host) || packet.host !== lead.full.host ||
        lead.members?.get(guest.id) !== guest.address) return false;
    const next = address(message.room, 'lead', claim);
    // A lost grant may be retried, but only from the original guest with
    // the same private succession key. Retrying never extends the timeout.
    if (lead.full.handoff === guest.id && lead.address === next) return true;
    if (!lead.full.depart && now - lead.seen <= hostTimeout) return false;
    if (guest.full.n !== packet.n || next === lead.address) return false;
    let winner;
    for (const [uid, addr] of lead.members) {
      const seat = room.get(uid), rank = seat?.full?.rank;
      if (seat?.address !== addr || now - seat.seen >= candidateTimeout ||
          seat.full.host !== lead.full.host || !Number.isInteger(rank) || rank < 1 || rank > 9999) continue;
      if (!winner || rank < winner.full.rank || rank === winner.full.rank && uid < winner.id) winner = seat;
    }
    if (winner !== guest) return false;
    for (const seat of room.values()) {
      clearChannel(seat);
      seat.wire = null;
    }
    lead.address = next;
    lead.seen = now;
    lead.full = { ...lead.full, handoff: guest.id, depart: 0 };
    return true;
  }
  function sweep() {
    const now = clock();
    for (const [rid, room] of rooms) {
      for (const seat of room.values()) {
        if (now - seat.seen >= reservedMs) remove(room, seat);
        else if (!visible(seat, now) && seat.conn) seat.conn.socket.terminate();
      }
      if (!room.size) rooms.delete(rid);
    }
  }
  function link(message) {
    const { id, room: rid, packet, wire, leave, edge } = message;
    const addr = identity(message), now = clock();
    let room = rooms.get(rid), seat = room?.get(id);
    if (leave) {
      if (seat?.address === addr) {
        if (id === 'lead' && message.version === 12 && seat.members?.size &&
            [...seat.members].some(([uid, a]) => room.get(uid)?.address === a && now - room.get(uid).seen < 5000)) {
          // Preserve the last full authoritative snapshot while members vote.
          // Clear pending deliveries and prevent late packets reviving the host.
          seat.full = { ...seat.full, depart: 1 };
          seat.wire = null;
          clearChannel(seat);
        } else {
          remove(room, seat);
          if (!room.size) rooms.delete(rid);
        }
      }
      return { bye: 1 };
    }
    update(message);
    check(JSON.stringify(packet).length <= (id === 'lead' ? 24000 : 4500), 413);
    if (wire != null) {
      check(typeof wire === 'object' && !Array.isArray(wire));
      check(JSON.stringify(wire).length <= 30000, 413);
    }
    if (!room) {
      check(rooms.size < maxRooms, 503);
      rooms.set(rid, room = new Map());
    }
    if (seat && now - seat.seen >= reservedMs) { remove(room, seat); seat = null; }
    check(!seat || (seat.address === addr && !seat.full.depart), 409);
    if (id === 'lead' && seat?.full.handoff) {
      check(valid(packet.host) && packet.host !== seat.full.host &&
        packet.n > seat.full.n && Array.isArray(packet.a), 409);
      // The guest's leave can race its first host update or be lost entirely.
      const retired = room.get(seat.full.handoff);
      if (retired && seat.members.get(retired.id) === retired.address) remove(room, retired);
    } else if (id === 'lead' && valid(seat?.full.host)) {
      check(packet.host === seat.full.host, 409);
    }
    const others = [...room.values()].filter(a => a.id !== id && visible(a, now));
    if (id !== 'lead') check(others.filter(a => a.id !== 'lead').length < 11, 409);
    if (!seat) {
      check(room.size < (id === 'lead' ? 33 : 32), 503);
      seat = { id, address: addr, tick: now, count: 0, waiters: new Set() };
      room.set(id, seat);
    }
    limit(seat, now);
    const lead = room.get('lead');
    const stale = id !== 'lead' && valid(lead?.full?.host) &&
      seat.full?.host === lead.full.host && packet.host !== lead.full.host;
    if (!stale) seat.seen = now;
    if (!stale && (!seat.full || packet.n >= seat.full.n)) {
      if (id === 'lead') seat.members = roster(room, packet, now);
      seat.full = packet;
    }
    if (!stale && wire && (!seat.wire || packet.n >= seat.wireSeq)) {
      seat.wire = wire;
      seat.wireSeq = packet.n;
    }
    const grant = id !== 'lead' && elect(room, lead, seat, message, now);
    return (id === 'lead' ? others : visible(lead, now) ? [lead] : []).sort((a, b) => b.seen - a.seen)
      .map(peer => {
        const signal = peer.wire?.[id];
        const snapshot = grant ? { ...peer.full, granted: true } : peer.full;
        const row = [peer.id, snapshot, signal ? { [id]: signal } : null];
        if (edge === 1 && !snapshot.handoff && !snapshot.depart) row.push([peer.address, pop]);
        return row;
      });
  }
  function authorize(message, now) {
    const addr = identity(message);
    const room = rooms.get(message.room), seat = room?.get(message.id);
    check(visible(seat, now) && seat.address === addr && !seat.full.depart && !seat.full.handoff, 403);
    update(message);
    const active = room.get('lead')?.full;
    // During a host switch guests keep their own authenticated seats.
    // In-flight packets from the prior world are harmless no-ops. A guest
    // learns the new epoch through /link rather than a failed fast request.
    const stale = valid(active?.host) && (active.depart || active.handoff ||
      message.packet.host !== active.host);
    check(!stale || seat.id !== 'lead', 403);
    return { room, seat, stale };
  }
  function publish(room, seat, packet, now) {
    if (seat.latest && seat.latest.packet.n >= packet.n) return;
    seat.latest = { at: now, packet, wire: JSON.stringify([[seat.id, packet]]) };
    if (seat.id === 'lead') {
      for (const target of room.values()) {
        if (target === seat || !visible(target, now)) continue;
        push(seat, target, now);
        for (const waiter of target.waiters) waiter.check(now);
      }
    } else {
      const lead = room.get('lead');
      if (visible(lead, now)) push(seat, lead, now);
    }
  }
  function quick(message, res) {
    const now = clock(), { room, seat, stale } = authorize(message, now);
    const { packet, take, hold, id } = message;
    limit(seat, now);
    if (stale) return [];
    check(JSON.stringify(packet).length <= (id === 'lead' ? 24000 : 4500), 413);
    const subs = subscriptions(id, take);
    publish(room, seat, packet, now);
    function rows(time) {
      const result = [];
      for (const [uid, sub] of subs) {
        const from = room.get(uid);
        if (recent(from, sub, time)) result.push([uid, from.latest.packet]);
      }
      return result;
    }
    if (id === 'lead' || !subs.size || !seq(hold) || !hold || seat.waiters.size >= 2 ||
        !Array.isArray(packet.c) || !packet.c.some(c => c?.[0] === hold && c[1] === 'f')) return rows(now);
    // Resolve on an actual matching host update, with bounded timeout and no polling.
    return new Promise(resolve => {
      const waiter = {
        check(time) {
          const current = rows(time), p = current[0]?.[1];
          if (p && (p.round !== packet.r || (Array.isArray(p.a) &&
              p.a.some(a => a?.[0] === id && (a[24] ?? a[23]) >= hold)))) waiter.finish(current);
        },
        finish(value) {
          clearTimeout(timer);
          seat.waiters.delete(waiter);
          res.off('close', cancel);
          resolve(value);
        }
      };
      const cancel = () => waiter.finish([]);
      const timer = setTimeout(() => waiter.finish(rows(clock())), 310);
      res.once('close', cancel);
      seat.waiters.add(waiter);
      waiter.check(now);
    });
  }
  function connect(socket) {
    const s = { socket, subs: new Map(), tick: clock(), count: 0 };
    socket.lastUpdate = performance.now();
    function cleanup() {
      if (s.seat?.conn === s) s.seat.conn = null;
      s.subs.clear();
    }
    socket.on('close', cleanup);
    socket.on('error', () => { cleanup(); socket.terminate(); });
    socket.on('message', (data, binary) => {
      if (socket.readyState !== WebSocket.OPEN) return;
      try {
        const now = clock();
        if (now - s.tick >= 1000) { s.tick = now; s.count = 0; }
        check(!binary && ++s.count <= 95);
        const msg = JSON.parse(data.toString());
        const { room, seat, stale } = authorize(msg, now);
        check((seat.id === 'lead' || data.length <= 5200) && (!s.seat || s.seat === seat));
        if (stale) return;
        s.subs = subscriptions(seat.id, msg.take, s.subs);
        if (!s.seat) {
          const prior = seat.conn;
          s.seat = seat;
          seat.conn = s;
          prior?.socket.terminate();
        }
        socket.lastUpdate = performance.now();
        publish(room, seat, msg.packet, now);
        for (const uid of s.subs.keys()) {
          const from = room.get(uid);
          if (from) push(from, seat, now);
        }
      } catch {
        cleanup();
        socket.close(1008, 'Invalid update');
      }
    });
  }
  function dispose() {
    for (const room of rooms.values()) for (const seat of room.values()) remove(room, seat);
    rooms.clear();
  }
  return { link, quick, connect, sweep, dispose };
}
