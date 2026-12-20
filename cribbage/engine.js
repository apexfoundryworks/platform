// Cribbage rules. Only the host phone runs these; the other phone just draws
// the state it is sent. Cards are numbers 0-51: rank = n % 13 + 1, suit = n / 13.

export const SUITS = ['♠', '♥', '♦', '♣'];
export const RANKS = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
export const rank = (c) => (c % 13) + 1;
export const suit = (c) => Math.floor(c / 13);
export const val = (c) => Math.min(rank(c), 10);
export const label = (c) => RANKS[rank(c)] + SUITS[suit(c)];
export const WIN = 121;

const other = (p) => 1 - p;

export function newGame(names, dealer = Math.random() < 0.5 ? 0 : 1) {
  return {
    names,
    scores: [0, 0],
    prev: [0, 0], // back peg
    dealer,
    round: 0,
    phase: 'lobby',
    deck: [],
    hands: [[], []],
    kept: [[], []],
    crib: [],
    discarded: [false, false],
    starter: null,
    dealId: 0,
    play: null,
    countStep: 0,
    counted: [], // [{p, what, pts, computer}]
    msg: `${names[dealer]} deals first.`,
    flash: null,
    flashId: 0,
    winner: null,
  };
}

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function deal(S) {
  const deck = shuffle([...Array(52).keys()]);
  const pone = other(S.dealer);
  S.hands = [[], []];
  for (let i = 0; i < 12; i++) S.hands[i % 2 === 0 ? pone : S.dealer].push(deck.pop());
  S.hands.forEach((h) => h.sort((a, b) => rank(a) - rank(b) || suit(a) - suit(b)));
  S.deck = deck;
  S.kept = [[], []];
  S.crib = [];
  S.discarded = [false, false];
  S.starter = null;
  S.play = null;
  S.countStep = 0;
  S.counted = [];
  S.round++;
  S.dealId++;
  S.phase = 'discard';
  S.msg = `${S.names[S.dealer]} deals. Pick 2 cards for the crib.`;
}

function addPts(S, p, n, why) {
  if (n <= 0 || S.phase === 'over') return;
  S.prev[p] = S.scores[p];
  S.scores[p] = Math.min(WIN, S.scores[p] + n);
  S.flash = { p, n, why, id: ++S.flashId };
  if (S.scores[p] >= WIN) {
    S.phase = 'over';
    S.winner = p;
    const loser = S.scores[other(p)];
    S.msg = `${S.names[p]} wins!` + (loser < 61 ? ' Double skunk!' : loser < 91 ? ' Skunk!' : '');
  }
}

export function discard(S, p, cards) {
  if (S.phase !== 'discard' || S.discarded[p]) return;
  if (!Array.isArray(cards) || cards.length !== 2 || cards[0] === cards[1]) return;
  if (!cards.every((c) => S.hands[p].includes(c))) return;
  S.hands[p] = S.hands[p].filter((c) => !cards.includes(c));
  S.crib.push(...cards);
  S.kept[p] = S.hands[p].slice();
  S.discarded[p] = true;
  if (S.discarded[0] && S.discarded[1]) {
    S.phase = 'cut';
    S.msg = `${S.names[other(S.dealer)]} cuts the deck.`;
  } else {
    S.msg = `${S.names[p]} is ready. Waiting for ${S.names[other(p)]}.`;
  }
}

export function cut(S, p) {
  if (S.phase !== 'cut' || p === S.dealer) return;
  S.starter = S.deck.splice(Math.floor(Math.random() * S.deck.length), 1)[0];
  S.phase = 'play';
  const pone = other(S.dealer);
  S.play = { turn: pone, count: 0, series: [], reset: false, played: [[], []], last: null };
  S.msg = `${S.names[pone]} plays first.`;
  if (rank(S.starter) === 11) {
    addPts(S, S.dealer, 2, 'his heels');
    if (S.phase !== 'over') S.msg = `Jack cut: 2 for ${S.names[S.dealer]}. ${S.names[pone]} plays first.`;
  }
}

// Points for the card just played, from the cards in the current count.
export function pegScore(series, count) {
  const why = [];
  let pts = 0;
  if (count === 15) { pts += 2; why.push('fifteen'); }
  if (count === 31) { pts += 2; why.push('thirty-one'); }
  const rs = series.map(rank);
  let k = 1;
  while (k < rs.length && rs[rs.length - 1 - k] === rs[rs.length - 1]) k++;
  if (k >= 2) {
    const p = [0, 0, 2, 6, 12][k];
    pts += p;
    why.push(['', '', 'pair', 'three of a kind', 'four of a kind'][k]);
  }
  for (let len = rs.length; len >= 3; len--) {
    const tail = rs.slice(-len);
    const set = new Set(tail);
    if (set.size === len && Math.max(...tail) - Math.min(...tail) === len - 1) {
      pts += len;
      why.push(`run of ${len}`);
      break;
    }
  }
  return { pts, why: why.join(' + ') };
}

const canPlay = (S, p) => S.hands[p].some((c) => S.play.count + val(c) <= 31);
export const playable = (S, p, c) => S.phase === 'play' && S.play.turn === p && S.play.count + val(c) <= 31;

export function playCard(S, p, c) {
  if (S.phase !== 'play' || S.play.turn !== p || !S.hands[p].includes(c)) return;
  const P = S.play;
  if (P.reset) { P.series = []; P.reset = false; }
  if (P.count + val(c) > 31) return;
  S.hands[p] = S.hands[p].filter((x) => x !== c);
  P.series.push(c);
  P.played[p].push(c);
  P.count += val(c);
  P.last = p;
  const { pts, why } = pegScore(P.series, P.count);
  S.msg = `${S.names[p]} plays ${label(c)}. Count ${P.count}.`;
  if (pts) {
    addPts(S, p, pts, why);
    if (S.phase === 'over') return;
    S.msg = `${S.names[p]}: ${why} for ${pts}.`;
  }
  advance(S, p);
}

function advance(S, p) {
  const P = S.play;
  const o = other(p);
  const bothOut = !S.hands[0].length && !S.hands[1].length;
  if (P.count === 31) return endSeries(S, o);
  if (canPlay(S, o)) { P.turn = o; return; }
  if (canPlay(S, p)) {
    P.turn = p;
    if (S.hands[o].length) S.msg += ` ${S.names[o]} says Go.`;
    return;
  }
  // Nobody can play: last card scores 1.
  addPts(S, p, 1, bothOut ? 'last card' : 'go');
  if (S.phase === 'over') return;
  S.msg += ` 1 for ${bothOut ? 'last card' : 'go'}.`;
  endSeries(S, o);
}

function endSeries(S, next) {
  const P = S.play;
  P.count = 0;
  P.reset = true;
  if (!S.hands[0].length && !S.hands[1].length) return toCount(S);
  if (!S.hands[next].length) next = other(next);
  P.turn = next;
}

function toCount(S) {
  S.phase = 'count';
  S.countStep = 0;
  S.msg += ` Time to count. ${S.names[other(S.dealer)]} counts first.`;
}

// Who enters points at each count step, and which cards they count.
export function countInfo(S) {
  const pone = other(S.dealer);
  return [
    { p: pone, what: 'hand', cards: S.kept[pone] },
    { p: S.dealer, what: 'hand', cards: S.kept[S.dealer] },
    { p: S.dealer, what: 'crib', cards: S.crib },
  ][S.countStep];
}

export function enterPoints(S, p, n) {
  if (S.phase !== 'count') return;
  const info = countInfo(S);
  if (!info || info.p !== p) return;
  n = Math.max(0, Math.min(29, Math.round(Number(n) || 0)));
  const computer = handScore(info.cards, S.starter, info.what === 'crib');
  S.counted.push({ p, what: info.what, pts: n, computer });
  addPts(S, p, n, info.what === 'crib' ? 'crib' : 'hand');
  if (S.phase === 'over') return;
  S.msg = `${S.names[p]} pegs ${n} for the ${info.what}.`;
  S.countStep++;
  if (S.countStep === 1) S.msg += ` ${S.names[S.dealer]} counts next.`;
  if (S.countStep === 2) S.msg += ` ${S.names[S.dealer]} counts the crib.`;
  if (S.countStep === 3) { S.phase = 'done'; S.msg += ' Hand over.'; }
}

export function nextHand(S) {
  if (S.phase !== 'done') return;
  S.dealer = other(S.dealer);
  deal(S);
}

// Full count of a hand (4 cards + starter), used only as a check.
export function handScore(hand, starter, isCrib) {
  if (hand.length !== 4 || starter == null) return 0;
  const all = [...hand, starter];
  let pts = 0;
  for (let m = 1; m < 32; m++) {
    let s = 0;
    for (let i = 0; i < 5; i++) if (m & (1 << i)) s += val(all[i]);
    if (s === 15) pts += 2;
  }
  for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) if (rank(all[i]) === rank(all[j])) pts += 2;
  for (let size = 5; size >= 3; size--) {
    let runs = 0;
    for (let m = 1; m < 32; m++) {
      const pick = all.filter((_, i) => m & (1 << i));
      if (pick.length !== size) continue;
      const rs = pick.map(rank);
      if (new Set(rs).size === size && Math.max(...rs) - Math.min(...rs) === size - 1) runs++;
    }
    if (runs) { pts += runs * size; break; }
  }
  const s0 = suit(hand[0]);
  if (hand.every((c) => suit(c) === s0)) {
    if (suit(starter) === s0) pts += 5;
    else if (!isCrib) pts += 4;
  }
  if (hand.some((c) => rank(c) === 11 && suit(c) === suit(starter))) pts += 1;
  return pts;
}

// What one phone is allowed to see.
export function viewFor(S, p) {
  const v = structuredClone(S);
  delete v.deck;
  const open = ['count', 'done', 'over'].includes(S.phase);
  const o = other(p);
  v.hands[o] = S.hands[o].map(() => null);
  if (!open) {
    v.kept[o] = [];
    v.crib = S.crib.map(() => null);
  }
  return v;
}
