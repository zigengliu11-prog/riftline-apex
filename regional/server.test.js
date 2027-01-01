import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { setTimeout as pause } from 'node:timers/promises';
import { WebSocket } from 'ws';
import { createRegion } from './server.js';

const origin = 'https://play.example.com';
const token = n => n.toString(16).padStart(24, '0');
const room = token(42);
const id = n => n ? token(n) : 'lead';
const key = n => token(n + 120);
const address = async n => {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(room + '|' + id(n) + '|' + key(n)));
  return Buffer.from(digest).subarray(0, 16).toString('hex');
};
const addresses = await Promise.all(Array.from({ length: 12 }, (_, n) => address(n)));
function frame(seat, n, others, override = {}) {
  return JSON.stringify({
    version: 12, room, id: id(seat), key: key(seat), packet: { n, c: [[n, 'f']] },
    take: others.map(other => [id(other), addresses[other], 0]), ...override
  });
}
async function waitFor(predicate) {
  const start = performance.now();
  while (!predicate()) {
    if (performance.now() - start > 2400) assert.fail('Relay did not reach expected state');
    await pause(4);
  }
}

const game = '<html><head><title>TEST</title></head><body>GAME_START</body></html>';
const jp = 'https://jp.example.com', site = 'https://site.example.com';
async function start(t, options = {}) {
  const hub = createRegion({ game, region: 'sg', sgOrigin: origin, jpOrigin: jp, siteOrigin: site, ...options });
  hub.server.listen(0, '127.0.0.1');
  await once(hub.server, 'listening');
  t.after(() => hub.stop());
  const base = 'http://127.0.0.1:' + hub.server.address().port;
  const url = base.replace('http:', 'ws:') + '/link-ws';
  async function open(caller = origin) {
    const ws = new WebSocket(url, { origin: caller });
    ws.rows = [];
    ws.on('message', data => ws.rows.push(...JSON.parse(data.toString())));
    await once(ws, 'open');
    return ws;
  }
  async function send(path, body, caller = origin, code = 200) {
    const res = await fetch(base + path, { method: 'POST', headers: {
      origin: caller, 'content-type': 'application/json'
    }, body });
    assert.equal(res.status, code);
    if (code === 200) {
      assert.equal(res.headers.get('x-rift-relay'), '12');
      assert.equal(res.headers.get('x-rift-fast'), '1');
      assert.equal(res.headers.get('x-rift-socket'), '1');
      assert.equal(res.headers.get('x-rift-resume'), '15');
      assert.equal(res.headers.get('access-control-allow-origin'), caller);
    }
    return res.json();
  }
  const login = (owner, n = 1, o = {}, code = 200) =>
    send('/link', frame(owner, n, [], { edge: 1, ...o }), origin, code);
  return { hub, url, base, open, send, login };
}

test('all three region labels, complete document, same-origin startup, health, allowlisted preflight and ping', async t => {
  const a = await start(t), b = await start(t, { region: 'jp' });
  const cn = 'https://cn.example.com', c = await start(t, { region: 'cn', cnOrigin: cn });
  for (const [node, region, pop] of [[a, 'sg', 'SIN'], [b, 'jp', 'NRT'], [c, 'cn', 'CN']]) {
    const ping = await fetch(node.base + '/ping?ts=22', { headers: { origin: site } });
    assert.deepEqual(await ping.json(), { ok: true, region, build: 22 });
    assert.equal(ping.headers.get('x-rift-pop'), pop);
    assert.equal(ping.headers.get('access-control-allow-origin'), site);
    assert.match(ping.headers.get('access-control-expose-headers'), /x-rift-region/);
    assert.equal((await fetch(node.base + '/healthz', { method: 'HEAD' })).status, 200);
    const opts = await fetch(node.base + '/link-fast', { method: 'OPTIONS', headers: { origin: jp } });
    assert.equal(opts.status, 204);
    assert.equal(opts.headers.get('access-control-allow-methods'), 'POST');
    const home = await fetch(node.base + '/?r=22');
    assert.equal(home.headers.get('content-encoding'), 'gzip');
    assert.equal(home.headers.get('x-rift-build'), '22');
    const html = await home.text();
    assert.ok(html.includes('GAME_START'));
    assert.ok(html.includes('window.__RIFT_REGION__="' + region + '"'));
    assert.ok(html.includes('"sg":"' + origin + '","jp":"' + jp + '"'));
    if (node === c) assert.ok(html.includes('"cn":"' + cn + '"'));
    const other = await fetch(node.base + '/index.html', { headers: { 'accept-encoding': 'gzip;q=0' } });
    assert.equal(other.headers.get('content-encoding'), null);
    assert.equal(await other.text(), html);
    assert.equal((await fetch(node.base + '/server.js')).status, 404);
    assert.equal((await fetch(node.base + '/link-ws')).status, 426);
  }
  assert.throws(() => createRegion({ game, cnOrigin: jp, jpOrigin: jp }));
  assert.throws(() => createRegion({ game, region: 'not-a-region' }));
  const single = await start(t, { region: undefined, sgOrigin: '', jpOrigin: '', siteOrigin: '' });
  const html = await (await fetch(single.base)).text();
  assert.ok(html.includes('r["cn"]=location.origin'));
  await single.send('/link', frame(0, 1, []), single.base);
  await single.send('/link', frame(0, 2, []), origin, 403);
  const local = await single.open(single.base);
  local.close();
});

test('12 seats maximum per region, credentials, private signalling, stale ordering, expiry and leave', async t => {
  let stamp = 5;
  const a = await start(t, { clock: () => stamp }), b = await start(t, { region: 'jp' });
  await a.login(0, 5, { wire: { [id(1)]: { answer: 1 }, [id(2)]: { answer: 2 } } });
  await a.login(0, 4, { wire: { [id(1)]: { answer: 33 } } });
  const guest = await a.login(1);
  assert.equal(guest[0][1].n, 5);
  assert.deepEqual(guest[0][2], { [id(1)]: { answer: 1 } });
  assert.deepEqual(guest[0][3], [addresses[0], 'SIN']);
  assert.deepEqual(await b.login(1), []);
  const [host] = await b.login(0, 1, { key: key(8) });
  assert.deepEqual(host[3], [addresses[1], 'NRT']);
  await a.login(0, 6, { key: key(9) }, 409);
  await a.login(1, 2, { leave: true, key: key(9) });
  await Promise.all(Array.from({ length: 10 }, (_, n) => a.login(n + 2)));
  await a.login(12, 1, {}, 409);
  assert.equal((await a.login(0, 6)).length, 11);
  await a.login(1, 2, { leave: true });
  await a.login(12);
  stamp += 16000;
  assert.deepEqual(await a.login(0, 7), []);
  await a.login(2, 1, { key: key(1) }, 409);
  stamp += 15000;
  await a.login(2, 1, { key: key(1) });
});

test('HTTP and socket share fast snapshots, holds resolve on matching ack and never reveal full signalling', async t => {
  const { open, send, login } = await start(t);
  await login(0);
  await login(1);
  const ws = await open(jp);
  ws.send(frame(0, 7, [1], { packet: { n: 7, round: 1, a: [] } }));
  const confirmation = send('/link-fast', frame(1, 9, [0], {
    hold: 9, packet: { n: 9, c: [[9, 'f']], r: 1 }
  }), site);
  await waitFor(() => ws.rows.length === 1);
  assert.equal(ws.rows[0][1].n, 9);
  const actor = Array(25).fill(0);
  actor[0] = id(1);
  actor[24] = 9;
  ws.send(frame(0, 8, [1], { packet: { n: 8, round: 1, a: [actor] } }));
  const held = await confirmation;
  assert.equal(held[0][1].n, 8);
  const response = await send('/link-fast', frame(1, 10, [0]));
  assert.equal(response[0][1].n, 8);
  const stale = await send('/link-fast', frame(1, 9, [0], { take: [['lead', addresses[0], 8]] }));
  assert.deepEqual(stale, []);
  const bad = await send('/link-fast', frame(1, 11, [0], { take: [['lead', addresses[1], 0]] }));
  assert.deepEqual(bad, []);
  await waitFor(() => ws.rows.length === 3);
  assert.deepEqual(ws.rows.map(a => a[1].n), [9, 10, 11]);
  assert.equal((await login(1, 12))[0][1].n, 1);
  await login(0, 13, { leave: true });
  await waitFor(() => ws.readyState === WebSocket.CLOSED);
  assert.deepEqual(await send('/link-fast', frame(1, 13, [0])), []);
});

test('room and credential isolation, invalid data, size limits and missing admission', async t => {
  const a = await start(t);
  await a.send('/link-fast', frame(0, 1, []), origin, 403);
  await a.send('/link', frame(0, 1, []), 'https://unknown.example.com', 403);
  await a.send('/link', '{', origin, 400);
  await a.send('/link', frame(1, 0, []), origin, 400);
  await a.send('/link', frame(1, 1, [], { packet: { n: 1, s: 'x'.repeat(4800) } }), origin, 413);
  await a.send('/link', '0'.repeat(65000), origin, 413);
  await a.login(0);
  await a.login(1);
  await a.send('/link-fast', frame(1, 1, [0], { key: key(2) }), origin, 403);
  await a.send('/link-fast', frame(1, 1, [0], { room: token(66) }), origin, 403);
  await a.send('/link-fast', frame(1, 1, [2]), origin, 400);
  const a2 = await a.open();
  const closed = once(a2, 'close', { signal: AbortSignal.timeout(2400) });
  a2.send(frame(1, 1, [0], { key: key(2) }));
  assert.equal((await closed)[0], 1008);
});

test('one host and 11 clients exchange 24 consecutive shot and confirmation snapshots without polling', async t => {
  const { open, hub, login } = await start(t);
  const guests = Array.from({ length: 11 }, (_, n) => n + 1);
  await Promise.all([0,...guests].map(uid => login(uid)));
  const [lead, ...peers] = await Promise.all(Array.from({ length: 12 }, () => open()));
  lead.send(frame(0, 1, guests));
  for (let i = 1; i <= 24; i++) {
    peers.forEach((ws, n) => ws.send(frame(n + 1, i, [0])));
    await waitFor(() => lead.rows.length >= i * 11);
    assert.deepEqual(lead.rows.slice(-11).map(([uid, packet]) => [uid, packet.n]).sort(),
      guests.map(n => [id(n), i]));
    lead.send(frame(0, i + 1, guests, { packet: { n: i + 1, ack: i, _edge: 'ignored' } }));
    await waitFor(() => peers.every(ws => ws.rows.length === i + 1));
    for (const ws of peers) assert.deepEqual(ws.rows.at(-1), ['lead', { n: i + 1, ack: i }]);
  }
  assert.equal(hub.size, 12);
  [lead, ...peers].forEach(ws => ws.close());
  await waitFor(() => hub.size === 0);
});

test('fresh socket supersedes the same owner without deleting the replacement', async t => {
  const { hub, open, login } = await start(t);
  await login(0); await login(1);
  const [lead, old, current] = await Promise.all(Array.from({ length: 3 }, () => open()));
  lead.send(frame(0, 7, [1]));
  old.send(frame(1, 2, [0]));
  await waitFor(() => lead.rows.length === 1);
  current.send(frame(1, 3, [0], { take: [['lead', addresses[0], 7]] }));
  await waitFor(() => old.readyState === WebSocket.CLOSED && lead.rows.length === 2);
  assert.equal(hub.size, 2);
  lead.send(frame(0, 8, [1]));
  await waitFor(() => current.rows.length === 1);
  assert.equal(current.rows[0][1].n, 8);
});

test('exact origin, path, admission cap and idle expiry', async t => {
  assert.throws(() => createRegion({ game, sgOrigin: '*' }));
  assert.throws(() => createRegion({ game, sgOrigin: 'http://play.example.com' }));
  const { hub, url, open, login } = await start(t, { maxClients: 1, idleMs: 120 });
  await login(0);
  async function reject(target, caller, expected) {
    const ws = new WebSocket(target, { origin: caller });
    const [, response] = await once(ws, 'unexpected-response');
    response.resume();
    assert.equal(response.statusCode, expected);
  }
  await reject(url, origin + '.invalid', 403);
  await reject(url, undefined, 403);
  await reject(url + '?room=abc', origin, 404);
  const ws = await open();
  ws.send(frame(0, 1, []));
  await waitFor(() => hub.size === 1);
  await reject(url, origin, 503);
  await waitFor(() => ws.readyState === WebSocket.CLOSED && hub.size === 0);
});

test('reject wrong seat, malformed address, oversize, rate flooding, binary, changed key', async t => {
  const { open, login } = await start(t);
  await login(0); await login(1);
  for (const [msgs, code] of [
    [[frame(1, 1, [2])], 1008],
    [[frame(1, 1, [], { take: [['lead', 'invalid', 0]] })], 1008],
    [[frame(0, 1, [1, 1])], 1008],
    [[frame(1, 1, [0], { packet: { n: 1, text: 'x'.repeat(5201) } })], 1008],
    [['x'.repeat(29501)], 1009],
    [[Buffer.from('binary')], 1008],
    [[frame(1, 1, [0]), frame(1, 2, [0], { key: key(2) })], 1008],
    [Array.from({ length: 96 }, (_, n) => frame(1, n + 1, [0])), 1008]
  ]) {
    const ws = await open();
    const done = once(ws, 'close', { signal: AbortSignal.timeout(2400) });
    msgs.forEach(m => ws.send(m));
    assert.equal((await done)[0], code);
  }
});

// Clock-controlled HTTP tests keep the server's own election and WS validation
// active. Only wall-clock passage and guest input packets are simulated.
async function election(t) {
  let now = 100;
  const host = token(700), next = token(701), secret = n => token(300 + n);
  const ctx = await start(t, { region: 'cn', clock: () => now });
  const { login } = ctx;
  const guest = (i, n, rank, claim, extra = {}, code = 200) =>
    login(i, n, { packet: { host, n, rank }, claim, ...extra }, code);
  const snapshot = { n: 6, host, a: [['lead'], [id(1)], [id(2)]], round: 4, s: [27, 36],
    backup: [571, [4, 9], {}, [0, 0, 0]], f18: [0, 1, 0, 1, 0, 1] };
  await login(0, 1, { packet: { n: 1, host, a: [['lead']] } });
  await guest(1, 1, 75);
  await guest(2, 1, 31);
  await guest(3, 1, 1); // Waiting, outside the authoritative roster.
  await login(0, 6, { packet: snapshot, wire: { [id(1)]: { sdp: 'private' } } });
  return { ...ctx, host, next, secret, snapshot, guest, advance(dt) { now += dt; } };
}

test('departed host grants to one admitted owner, retries are private, old HTTP and WS authority end', async t => {
  const { guest, secret, snapshot, next, open, login, send, host } = await election(t);
  const leadSocket = await open();
  const departed = once(leadSocket, 'close', { signal: AbortSignal.timeout(2500) });
  leadSocket.send(frame(0, 7, [1], { packet: { n: 7, host, granted: true, handoff: id(1), depart: 1 } }));
  const rows = await send('/link-fast', frame(1, 2, [0], { packet: { n: 2, host } }));
  await waitFor(() => leadSocket.rows.length === 1);
  const feed = rows.length ? rows : await send('/link-fast', frame(1, 3, [0], { packet: { n: 3, host } }));
  assert.deepEqual(feed[0][1], { n: 7, host });
  assert.equal((await guest(2, 4, 31, secret(2)))[0][1].granted, undefined);
  await login(0, 8, { leave: true, key: key(9) });
  assert.equal((await guest(2, 5, 31, secret(2)))[0][1].depart, undefined);
  await login(0, 8, { leave: true });
  await departed;
  await login(0, 9, { packet: { n: 9, host } }, 409);
  await send('/link-fast', frame(0, 9, []), origin, 403);
  await guest(2, 6, 1, secret(2), { key: key(1) }, 409);
  const slow = (await guest(1, 6, 75, secret(1)))[0];
  assert.equal(slow[1].depart, 1);
  assert.equal(slow[1].granted, undefined);
  assert.equal(slow[2], null);
  assert.equal(slow.length, 3);
  assert.equal((await guest(3, 6, 1, secret(3)))[0][1].granted, undefined);
  const won = (await guest(2, 7, 31, secret(2)))[0][1];
  assert.deepEqual(won, { ...snapshot, handoff: id(2), depart: 0, granted: true });
  assert.equal((await guest(2, 8, 31, secret(9)))[0][1].granted, undefined);
  assert.equal((await guest(1, 8, 1, secret(1)))[0][1].granted, undefined);
  assert.deepEqual((await guest(2, 9, 31, secret(2)))[0][1], won);
  await login(0, 10, { packet: { n: 10, host: next } }, 409);
  await send('/link-fast', frame(0, 10, [], { key: secret(2) }), origin, 403);
  const changed = { ...snapshot, n: 4102, host: next, a: [['lead'], [id(1)]] };
  const peers = await login(0, changed.n, { packet: changed, key: secret(2) });
  assert.ok(peers.every(([uid]) => uid !== id(2)));
  const migrated = (await guest(1, 11, 50, secret(1)))[0];
  assert.deepEqual(migrated[1], changed);
  assert.equal(migrated[2], null);
  assert.notEqual(migrated[3][0], addresses[0]);
  assert.equal(migrated[3][1], 'CN');
  assert.deepEqual(await send('/link-fast', frame(1, 12, [0], { packet: { n: 12, host } })), []);
  assert.deepEqual(await send('/link-fast', frame(0, 4103, [1], {
    key: secret(2), packet: { n: 4103, host: next }
  })), []);
});

test('host timeout and lost winner use the same snapshot and never double-grant', async t => {
  const { guest, secret, advance, snapshot, login, next } = await election(t);
  advance(4900);
  assert.equal((await guest(1, 2, 51, secret(1)))[0][1].granted, undefined);
  advance(201);
  await guest(2, 2, 51);
  const [highId, lowId] = await Promise.all([guest(2, 3, 51, secret(2)), guest(1, 3, 51, secret(1))]);
  assert.equal(highId[0][1].granted, undefined);
  assert.equal(lowId[0][1].granted, true);
  advance(4999);
  assert.equal((await guest(2, 4, 4, secret(2)))[0][1].granted, undefined);
  advance(102);
  const second = (await guest(2, 5, 4, secret(2)))[0][1];
  assert.deepEqual(second, { ...snapshot, handoff: id(2), depart: 0, granted: true });
  await login(0, 4000, { packet: { ...snapshot, n: 4000, host: next }, key: secret(1) }, 409);
  await login(0, 4000, { packet: { ...snapshot, n: 4000, host: next }, key: secret(2) });
});

test('an id reclaimed after leaving cannot inherit another seat’s election eligibility', async t => {
  const { guest, secret, advance, login } = await election(t);
  await login(1, 4, { leave: true });
  advance(5300);
  const fake = await guest(1, 5, 1, secret(1), { key: key(9) });
  assert.equal(fake[0][1].granted, undefined);
  assert.equal((await guest(2, 6, 200, secret(2)))[0][1].granted, true);
});
