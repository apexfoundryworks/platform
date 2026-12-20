// Two-phone cribbage. The phone that starts the game (the host) runs the rules
// in engine.js and sends each phone what it may see. The phone that joins sends
// its taps to the host. Phones talk directly over WebRTC; the free PeerJS broker
// only introduces them. Add ?local=1 to both tabs to link two tabs in one
// browser without any network (handy for testing).
import * as E from './engine.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const LOCAL = params.has('local');
const ID_PREFIX = 'apex-cribbage-v1-';
const COLORS = ['#e0344f', '#4fa8d8'];

let role = null; // 'host' | 'guest'
let me = 0;
let S = null; // host: full state; guest: last view received
let link = null;
let connected = false;

// ---------- small helpers ----------
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const show = (id) => document.querySelectorAll('.screen').forEach((s) => (s.hidden = s.id !== id));
const store = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch {} },
};
function cardHtml(c, cls = '', attrs = '') {
  if (c == null) return `<div class="card back ${cls}" ${attrs}></div>`;
  const red = E.suit(c) === 1 || E.suit(c) === 2;
  return `<button class="card ${red ? 'red' : ''} ${cls}" data-c="${c}" aria-label="${E.label(c)}" ${attrs}><span class="r">${E.RANKS[E.rank(c)]}</span><span class="s">${E.SUITS[E.suit(c)]}</span></button>`;
}
const name = (p) => esc(S.names[p] || (p ? 'Player 2' : 'Player 1'));
function setStatus() {
  $('status').innerHTML = !role ? '<a href="../">Apex</a>' : `<span class="dot ${connected ? '' : 'off'}">${connected ? 'Connected' : view ? 'Not connected' : 'Waiting'}</span>`;
}

// ---------- connection ----------
let peerLib = null;
function loadPeer() {
  peerLib ??= new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = new URL('./vendor/peerjs.min.js', import.meta.url).href;
    s.onload = () => res(window.Peer);
    s.onerror = () => rej(new Error('Could not load PeerJS'));
    document.head.append(s);
  });
  return peerLib;
}

function localLink(code, mine, h) {
  const ch = new BroadcastChannel('apex-cribbage-' + code);
  ch.onmessage = (e) => {
    if (e.data.from === mine) return;
    if (e.data.t === 'ping' && mine === 'host') { ch.postMessage({ from: mine, t: 'welcome', probe: true }); return; }
    if (e.data.t === 'welcome' && e.data.probe) return;
    if (e.data.t === 'knock' && mine === 'host') { ch.postMessage({ from: mine, t: 'welcome' }); h.onOpen(); return; }
    if (e.data.t === 'welcome' && mine === 'guest') { h.onOpen(); return; }
    h.onData(e.data);
  };
  if (mine === 'guest') ch.postMessage({ from: mine, t: 'knock' });
  h.onReady?.();
  return { send: (m) => ch.postMessage({ ...m, from: mine }) };
}

async function hostLink(code, h) {
  // Always listen on this browser too, so a second tab can join without network.
  const local = localLink(code, 'host', h);
  if (LOCAL) return local;
  const Peer = await loadPeer();
  let conn = null;
  const peer = new Peer(ID_PREFIX + code, { debug: 1 });
  peer.on('open', () => h.onReady?.());
  peer.on('connection', (c) => {
    // A newer connection (say, the other phone reloaded) replaces the old one.
    conn?.close();
    conn = c;
    c.on('open', () => h.onOpen());
    c.on('data', (m) => h.onData(m));
    c.on('close', () => { if (conn === c) h.onClose(); });
  });
  peer.on('disconnected', () => setTimeout(() => !peer.destroyed && peer.reconnect(), 1500));
  peer.on('error', (e) => h.onError?.(e));
  return { send: (m) => { local.send(m); if (conn?.open) conn.send(m); }, peer };
}

// Is the game's host open in another tab of this browser?
function localProbe(code) {
  return new Promise((res) => {
    const ch = new BroadcastChannel('apex-cribbage-' + code);
    const done = (v) => { ch.close(); res(v); };
    ch.onmessage = (e) => e.data.t === 'welcome' && done(true);
    ch.postMessage({ from: 'probe', t: 'ping' });
    setTimeout(() => done(false), 700);
  });
}

async function guestLink(code, h) {
  if (LOCAL || (await localProbe(code))) return localLink(code, 'guest', h);
  const Peer = await loadPeer();
  const peer = new Peer({ debug: 1 });
  let conn = null;
  let tries = 0;
  const dial = () => {
    conn = peer.connect(ID_PREFIX + code, { reliable: true });
    conn.on('open', () => { tries = 0; h.onOpen(); });
    conn.on('data', (m) => h.onData(m));
    conn.on('close', () => { h.onClose(); retry(); });
  };
  const retry = () => { if (tries++ < 40) setTimeout(() => (peer.disconnected ? peer.reconnect() : dial()), 2500); };
  peer.on('open', dial);
  peer.on('error', (e) => {
    if (e.type === 'peer-unavailable') { h.onError?.(e); if (connected || tries) retry(); }
    else h.onError?.(e);
  });
  return { send: (m) => conn?.open && conn.send(m), peer };
}

// ---------- host ----------
function newCode() { return String(1000 + Math.floor(Math.random() * 9000)); }

async function startHost() {
  role = 'host'; me = 0;
  const myName = $('name').value.trim() || 'Player 1';
  S = E.newGame([myName, 'Player 2']);
  let code = newCode();
  show('s-lobby');
  setStatus();
  const joinUrl = () => {
    const u = new URL(location.href);
    u.search = ''; u.hash = '';
    u.searchParams.set('join', code);
    if (LOCAL) u.searchParams.set('local', '1');
    return u.href;
  };
  const handlers = {
    onReady() { $('lobby-code').textContent = code; drawQr(joinUrl()); },
    onOpen() { connected = true; setStatus(); },
    onClose() { connected = false; setStatus(); render(); },
    onData(m) {
      if (m.t === 'hello') {
        S.names[1] = String(m.name || 'Player 2').slice(0, 14);
        if (S.phase === 'lobby') { E.deal(S); S.msg = `${S.names[S.dealer]} deals. Pick 2 cards for the crib.`; }
        show('s-game');
        sync();
      } else if (m.t === 'act') { apply(1, m); }
    },
    onError(e) {
      if (e.type === 'unavailable-id') { link?.peer?.destroy(); code = newCode(); hostLink(code, handlers).then((l) => (link = l)); }
      else $('lobby-msg').textContent = 'Connection problem: ' + (e.type || e.message) + '. Retrying…';
    },
  };
  $('b-copy').onclick = async () => {
    try { await navigator.clipboard.writeText(joinUrl()); $('b-copy').textContent = 'Link copied'; }
    catch { $('b-copy').textContent = joinUrl(); }
  };
  try { link = await hostLink(code, handlers); }
  catch { $('lobby-msg').textContent = "Couldn't load the connection library. Check your internet and reload."; }
}

async function drawQr(url) {
  try {
    const { default: qrcode } = await import('./vendor/qrcode.mjs');
    const qr = qrcode(0, 'M');
    qr.addData(url);
    qr.make();
    $('qr').innerHTML = qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true }).replace(/fill="black"/g, 'fill="#0b1f3a"');
  } catch { $('qr').hidden = true; }
}

function apply(p, a) {
  if (!S) return;
  switch (a.type) {
    case 'discard': E.discard(S, p, a.cards); break;
    case 'cut': E.cut(S, p); break;
    case 'play': E.playCard(S, p, a.card); break;
    case 'enter': E.enterPoints(S, p, a.pts); break;
    case 'next': E.nextHand(S); break;
    case 'again':
      if (S.phase === 'over') { const names = S.names; S = E.newGame(names, 1 - S.winner); E.deal(S); }
      break;
  }
  sync();
}

function sync() {
  link?.send({ t: 'state', v: E.viewFor(S, 1) });
  view = E.viewFor(S, 0);
  render();
}

// ---------- guest ----------
async function startGuest(code) {
  role = 'guest'; me = 1;
  code = String(code).replace(/\D/g, '').slice(0, 4);
  if (code.length !== 4) { $('start-err').textContent = 'Enter the 4-digit code from the other phone.'; return; }
  const myName = $('name').value.trim() || 'Player 2';
  $('start-err').textContent = 'Connecting…';
  setStatus();
  try {
    link = await guestLink(code, {
      onOpen() { connected = true; setStatus(); link.send({ t: 'hello', name: myName }); },
      onClose() { connected = false; setStatus(); render(); },
      onData(m) { if (m.t === 'state') { view = m.v; S = view; show('s-game'); render(); } },
      onError(e) {
        if (!connected && e.type === 'peer-unavailable') $('start-err').textContent = `No game found with code ${code}. Check the code on the other phone.`;
      },
    });
  } catch { $('start-err').textContent = "Couldn't load the connection library. Check your internet and reload."; }
}

function act(type, extra = {}) {
  if (role === 'host') apply(0, { type, ...extra });
  else link?.send({ t: 'act', type, ...extra });
}

// ---------- board ----------
// 120 holes per player in four rows of 30 that snake back and forth,
// with the two players' lanes side by side, like a long board folded up.
function holeXY(p, n) {
  if (n <= 0) return [n < 0 ? 3 : 10, 18 + p * 11]; // -1: back peg's start hole
  if (n >= 121) return [7, 18 + 3 * 40 + 5.5];
  const row = Math.floor((n - 1) / 30);
  let col = (n - 1) % 30;
  if (row % 2) col = 29 - col;
  return [20 + col * 8.65 + Math.floor(col / 5) * 3.2, 18 + row * 40 + p * 11];
}
function buildBoard() {
  let s = '';
  for (let row = 0; row < 4; row++) {
    s += `<rect x="13" y="${10 + row * 40}" width="280" height="27" rx="7" fill="rgba(60,25,0,.22)"/>`;
  }
  for (let p = 0; p < 2; p++) {
    for (let n = 1; n <= 120; n++) {
      const [x, y] = holeXY(p, n);
      s += `<circle cx="${x.toFixed(1)}" cy="${y}" r="${n % 5 ? 1.7 : 2.1}" fill="#3b1d08"/>`;
    }
    for (const n of [-1, 0]) { const [sx, sy] = holeXY(p, n); s += `<circle cx="${sx}" cy="${sy}" r="1.9" fill="#3b1d08"/>`; }
  }
  const [fx, fy] = holeXY(0, 121);
  s += `<circle cx="${fx}" cy="${fy}" r="3" fill="#3b1d08"/>`;
  // row-end numbers and the skunk line
  [[30, 0], [60, 1], [90, 2], [120, 3]].forEach(([n, row]) => {
    const x = row % 2 ? 9 : 296;
    s += `<text x="${x}" y="${10 + row * 40 + 17}" font-size="7" fill="#fbe7c6" text-anchor="middle">${n}</text>`;
  });
  const [kx] = holeXY(0, 90);
  s += `<line x1="${kx + 4.5}" x2="${kx + 4.5}" y1="88" y2="119" stroke="#fbe7c6" stroke-width=".8" stroke-dasharray="2 2"/>`;
  for (let p = 0; p < 2; p++) for (const k of ['back', 'front']) {
    s += `<g class="peg" id="peg-${p}-${k}"><circle r="${k === 'front' ? 4 : 3.4}" fill="${COLORS[p]}" stroke="#fff" stroke-width="1.2"/></g>`;
  }
  $('board').innerHTML = s;
}
function movePegs(v) {
  for (let p = 0; p < 2; p++) {
    const front = holeXY(p, v.scores[p]);
    const back = holeXY(p, v.scores[p] ? v.prev[p] || -1 : -1);
    $(`peg-${p}-front`).style.transform = `translate(${front[0]}px,${front[1]}px)`;
    $(`peg-${p}-back`).style.transform = `translate(${back[0]}px,${back[1]}px)`;
  }
}

// ---------- rendering ----------
let view = null;
let sel = new Set();
let playSel = null;
let entry = 0;
let lastDeal = -1;
let lastFlash = 0;
let lastPhaseKey = '';

function render() {
  const v = view;
  if (!v) return;
  const o = 1 - me;
  const phaseKey = `${v.dealId}-${v.phase}-${v.countStep}`;
  if (phaseKey !== lastPhaseKey) { sel = new Set(); playSel = null; entry = 0; lastPhaseKey = phaseKey; }

  $('banner').innerHTML = connected ? '' : `<div class="banner">The other phone is not connected. ${role === 'guest' ? 'Trying again…' : 'Waiting for it to come back…'}</div>`;
  movePegs(v);
  $('scores').innerHTML = [0, 1].map((p) => `<div class="score" style="--c:${COLORS[p]}"><span class="nm">${name(p)}${p === me ? ' (you)' : ''}</span>${v.dealer === p ? '<span class="tag">crib</span>' : ''}<b>${v.scores[p]}</b></div>`).join('');

  const counting = ['count', 'done'].includes(v.phase);
  $('opp').innerHTML = counting || v.phase === 'over' ? '' : v.hands[o].map(() => cardHtml(null, 'sm')).join('');

  // middle of the table
  let mid = '';
  if (counting) {
    const info = v.phase === 'count' ? E.countInfo(v) : null;
    if (info) {
      mid += `<p class="center" style="margin:0 0 6px">${info.p === me ? 'Your' : name(info.p) + "'s"} ${info.what}</p>`;
      mid += `<div class="show">${info.cards.map((c) => cardHtml(c, 'sm', 'tabindex="-1"')).join('')}<span class="plus">+</span>${cardHtml(v.starter, 'sm', 'tabindex="-1"')}</div>`;
    }
    mid += `<div class="note" style="margin-top:8px">${v.counted.map((c) => `${name(c.p)}'s ${c.what}: ${c.pts}${c.pts !== c.computer ? ` <span style="color:var(--gold)">(computer counts ${c.computer})</span>` : ''}`).join('<br>')}</div>`;
    if (v.phase === 'done') mid = `<p class="center" style="margin:0 0 4px">Hand ${v.round} counted</p>` + mid;
  } else if (v.phase === 'over') {
    mid = `<div class="center"><div style="font-size:2rem;font-weight:800">${v.winner === me ? 'You win!' : name(v.winner) + ' wins'}</div><p class="small">${v.scores[0]} to ${v.scores[1]}</p></div>`;
  } else {
    const P = v.play;
    const cribOwner = v.dealer === me ? 'Your' : name(v.dealer) + "'s";
    mid = `<div class="mid">
      <div><div class="deck" id="deck">${cardHtml(null)}${v.starter != null ? cardHtml(v.starter, 'starter', 'tabindex="-1"') : ''}</div>
        <div class="crib" style="margin-top:14px">${v.crib.length ? `<span style="display:flex">${v.crib.map(() => cardHtml(null, 'sm', 'style="--w:22px"')).join('')}</span>` : ''}</div>
        <div class="small" style="font-size:.7rem;margin-top:2px">${cribOwner} crib</div></div>
      <div>${P ? `<div class="count">${P.reset ? 'New count' : 'Count'}<b>${P.reset ? 0 : P.count}</b></div>
        <div class="pile ${P.reset ? 'old' : ''}">${P.series.map((c, i) => cardHtml(c, 'p' + whoPlayed(P, c), 'tabindex="-1"')).join('')}</div>` : ''}</div>
    </div>`;
  }
  $('middle').innerHTML = mid;
  $('msg').textContent = v.msg;

  // my hand
  let hand = [];
  if (v.phase === 'discard' || v.phase === 'cut' || v.phase === 'play') hand = v.hands[me];
  else if (counting) {
    const info = v.phase === 'count' ? E.countInfo(v) : null;
    if (!info || info.p !== me || info.what !== 'hand') hand = v.kept[me]; // don't show it twice
  }
  $('hand').innerHTML = hand.map((c) => {
    let cls = '';
    if (v.phase === 'discard' && sel.has(c)) cls = 'sel';
    if (v.phase === 'play') {
      if (playSel === c) cls = 'sel';
      if (v.play.turn === me && !E.playable(v, me, c)) cls += ' dim';
      if (v.play.turn !== me) cls += ' dim';
    }
    return cardHtml(c, cls);
  }).join('');

  $('act').innerHTML = actions(v);
  wire(v);

  if (v.dealId !== lastDeal && v.phase === 'discard') { lastDeal = v.dealId; dealAnimation(v); }
  else lastDeal = v.dealId;
  if (v.flash && v.flash.id !== lastFlash) {
    const first = lastFlash === 0 && role === 'guest';
    lastFlash = v.flash.id;
    if (!first) toast(`${name(v.flash.p)} +${v.flash.n}<br><small>${esc(v.flash.why)}</small>`);
  }
}

function whoPlayed(P, c) { return P.played[0].includes(c) ? 0 : 1; }

function actions(v) {
  const o = 1 - me;
  switch (v.phase) {
    case 'discard':
      if (v.discarded[me]) return `<p class="prompt">Waiting for ${name(o)} to pick crib cards…</p>`;
      return `<p class="prompt">Pick 2 cards for ${v.dealer === me ? 'your' : name(v.dealer) + "'s"} crib</p><button class="btn" id="a-discard" ${sel.size === 2 ? '' : 'disabled'}>Send to crib</button>`;
    case 'cut':
      return v.dealer === me ? `<p class="prompt">Waiting for ${name(o)} to cut…</p>` : '<button class="btn" id="a-cut">Cut the deck</button>';
    case 'play':
      if (v.play.turn !== me) return `<p class="prompt">${name(o)}'s turn</p>`;
      return playSel == null ? '<p class="prompt">Your turn. Tap a card to play.</p>' : `<button class="btn" id="a-play">Play ${E.label(playSel)}</button>`;
    case 'count': {
      const info = E.countInfo(v);
      if (info.p !== me) return `<p class="prompt">${name(info.p)} is counting their ${info.what}…</p>`;
      return `<p class="prompt">How many points in your ${info.what}?</p>
        <div class="enter"><button id="a-minus" aria-label="One less">−</button><div class="num" id="a-num">${entry}</div><button id="a-plus" aria-label="One more">+</button></div>
        <div class="chips">${[0, 2, 4, 6, 8, 10, 12].map((n) => `<button data-n="${n}">${n}</button>`).join('')}</div>
        <button class="btn" id="a-enter">Peg ${entry}</button>`;
    }
    case 'done':
      return '<button class="btn" id="a-next">Deal next hand</button>';
    case 'over':
      return '<button class="btn" id="a-again">Play again</button>';
  }
  return '';
}

function wire(v) {
  $('hand').querySelectorAll('.card').forEach((el) => {
    const c = Number(el.dataset.c);
    el.onclick = () => {
      if (v.phase === 'discard' && !v.discarded[me]) {
        if (sel.has(c)) sel.delete(c);
        else if (sel.size < 2) sel.add(c);
        render();
      } else if (v.phase === 'play' && v.play.turn === me && E.playable(v, me, c)) {
        if (playSel === c) { playSel = null; act('play', { card: c }); }
        else { playSel = c; render(); }
      }
    };
  });
  const on = (id, f) => { const el = $(id); if (el) el.onclick = f; };
  on('a-discard', () => act('discard', { cards: [...sel] }));
  on('a-cut', () => act('cut'));
  on('a-play', () => { const c = playSel; playSel = null; act('play', { card: c }); });
  on('a-next', () => act('next'));
  on('a-again', () => act('again'));
  const setEntry = (n) => { entry = Math.max(0, Math.min(29, n)); $('a-num').textContent = entry; $('a-enter').textContent = `Peg ${entry}`; };
  on('a-minus', () => setEntry(entry - 1));
  on('a-plus', () => setEntry(entry + 1));
  $('act').querySelectorAll('[data-n]').forEach((b) => (b.onclick = () => setEntry(Number(b.dataset.n))));
  on('a-enter', () => act('enter', { pts: entry }));
}

function dealAnimation(v) {
  const deck = $('deck');
  if (!deck || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const d = deck.getBoundingClientRect();
  const iAmPone = v.dealer !== me;
  const fly = (el, order) => {
    const r = el.getBoundingClientRect();
    el.animate(
      [{ transform: `translate(${d.left - r.left}px,${d.top - r.top}px) rotate(-20deg)`, opacity: 1 }, { transform: 'none', opacity: 1 }],
      { duration: 380, delay: order * 170, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'backwards' },
    );
  };
  $('hand').querySelectorAll('.card').forEach((el, k) => fly(el, 2 * k + (iAmPone ? 0 : 1)));
  $('opp').querySelectorAll('.card').forEach((el, k) => fly(el, 2 * k + (iAmPone ? 1 : 0)));
}

let toastTimer = 0;
function toast(html) {
  const t = $('toast');
  t.innerHTML = html;
  t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), 1600);
}

// ---------- start ----------
buildBoard();
setStatus();
$('name').value = store.get('cribbage-name') || '';
$('name').addEventListener('input', () => store.set('cribbage-name', $('name').value.trim()));
$('b-host').onclick = startHost;
$('b-join').onclick = () => startGuest($('join-code').value);
$('join-code').addEventListener('keydown', (e) => { if (e.key === 'Enter') startGuest($('join-code').value); });
const joinCode = params.get('join');
if (joinCode) {
  $('join-code').value = joinCode;
  $('start-err').textContent = 'Type your name, then tap Join.';
  $('b-join').focus();
}
