import './style.css';
import { players, nicknames, questions } from './data/sample.js';
import { createMatcher } from './lib/matcher.js';
import { rarity, TIERS } from './lib/rarity.js';
import { createPlayClock } from './ui/playclock.js';
import { mountTurf } from './ui/turf.js';

const ROUNDS = 7;
const SECONDS = 25;
const DOWNS = 3;
const ORDINAL = ['1st', '2nd', '3rd'];

const matcher = createMatcher(players, nicknames);
const $ = (id) => document.getElementById(id);
const clock = createPlayClock($('clockFace'));
mountTurf($('turf'));

let game = null;   // { index, results: [], total }
let round = null;  // { q, downsUsed, tried, deadline, phase: 'guess' | 'confirm' | 'over' }
let frame = 0;

// ---------- tiny DOM helper: text only, never raw HTML from data ----------
function el(tag, cls, ...kids) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  for (const k of kids) if (k != null) n.append(k);
  return n;
}
const schools = (p) => p.schools.join(' · ');
const show = (id) => ['intro', 'play', 'final'].forEach((s) => { $(s).hidden = s !== id; });

// ---------- game flow ----------
function newGame() {
  game = { index: 0, results: [], total: 0 };
  $('scoreNum').textContent = '0';
  show('play');
  startRound();
}

function startRound() {
  const q = questions[game.index];
  round = { q, downsUsed: 0, tried: [], deadline: Date.now() + SECONDS * 1000, phase: 'guess' };

  $('unit').textContent = q.unit;
  $('roundLabel').textContent = `Round ${game.index + 1} of ${ROUNDS}`;
  $('roundNum').textContent = `${game.index + 1}/${ROUNDS}`;
  $('prompt').textContent = q.prompt;
  $('detail').textContent = q.detail;
  $('guessForm').hidden = false;
  $('confirm').hidden = true;
  $('outcome').hidden = true;
  $('downs').hidden = false;
  $('card').classList.remove('missed');
  $('guessInput').value = '';
  say('');
  renderDowns();
  window.scrollTo({ top: 0 });
  $('guessInput').focus();
  tick();
}

function tick() {
  cancelAnimationFrame(frame);
  if (round.phase === 'over') return;
  const ms = round.deadline - Date.now();
  clock.set(Math.max(0, Math.ceil(ms / 1000)));
  $('clock').classList.toggle('hurry', ms <= 5000);
  if (ms <= 0) return endRound(null, 'time');
  frame = requestAnimationFrame(tick);
}

// ---------- downs (guesses) ----------
function renderDowns() {
  const wrap = $('downs');
  wrap.replaceChildren(el('span', 'downs-l', 'Down'));
  for (let i = 0; i < DOWNS; i++) {
    const state = i < round.downsUsed ? 'used' : i === round.downsUsed ? 'now' : 'later';
    wrap.append(el('span', `down ${state}`, String(i + 1)));
  }
}

function say(msg, kind = '') {
  const s = $('say');
  s.textContent = msg;
  s.className = `say ${kind}`;
}

// ---------- submitting an answer ----------
$('guessForm').addEventListener('submit', (e) => {
  e.preventDefault();
  if (round?.phase !== 'guess') return;
  const r = matcher.resolve($('guessInput').value);
  if (r.status === 'empty') return;
  if (r.status === 'unknown') {
    return say("We don't have a player by that name. Check the spelling. That didn't cost a down.", 'warn');
  }
  if (r.status === 'exact') return takeGuess(r.player);
  askConfirm(r.options);
});

// "Did you mean…?" Shown only after Submit. Answering it never costs a down.
function askConfirm(options) {
  round.phase = 'confirm';
  say('');
  const box = $('confirm');
  const typed = $('guessInput').value.trim();
  box.replaceChildren(
    el('p', 'confirm-q', options.length === 1 ? 'Did you mean' : 'Which one did you mean?'),
    el('p', 'confirm-typed', `You wrote “${typed}”`),
  );
  const list = el('div', 'confirm-list');
  for (const p of options) {
    const b = el('button', 'pick', el('span', 'pick-name', p.name), el('span', 'pick-school', schools(p)));
    b.type = 'button';
    b.addEventListener('click', () => { closeConfirm(); takeGuess(p); });
    list.append(b);
  }
  const no = el('button', 'btn ghost', 'No, let me fix it');
  no.type = 'button';
  no.addEventListener('click', () => { closeConfirm(); $('guessInput').select(); });
  box.append(list, no);
  $('guessForm').hidden = true;
  box.hidden = false;
  list.firstElementChild.focus();
}

function closeConfirm() {
  if (round.phase === 'confirm') round.phase = 'guess';
  $('confirm').hidden = true;
  $('guessForm').hidden = false;
  $('guessInput').focus();
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && round?.phase === 'confirm') closeConfirm();
});

function takeGuess(player) {
  if (round.phase !== 'guess') return;
  if (round.tried.includes(player.id)) return say(`You already tried ${player.name}.`, 'warn');
  round.tried.push(player.id);

  const answer = round.q.answers[player.id];
  if (answer) return endRound({ player, points: rarity.points(answer) });

  round.downsUsed += 1;
  renderDowns();
  $('guessInput').value = '';
  if (round.downsUsed >= DOWNS) return endRound(null, 'downs', player);
  say(`${player.name} isn't on this depth chart. ${ORDINAL[round.downsUsed]} down.`, 'bad');
  const card = $('card');
  card.classList.remove('shake');
  void card.offsetWidth;
  card.classList.add('shake');
}

// ---------- end of a round ----------
function endRound(hit, reason) {
  round.phase = 'over';
  cancelAnimationFrame(frame);
  $('guessForm').hidden = true;
  $('confirm').hidden = true;
  $('downs').hidden = true;
  say('');

  const tier = hit ? rarity.tier(hit.points) : null;
  game.results.push({ q: round.q, player: hit?.player ?? null, points: hit?.points ?? 0, tier, reason });
  game.total += hit?.points ?? 0;
  $('scoreNum').textContent = game.total;

  const box = $('outcome');
  if (hit) {
    box.replaceChildren(
      el('div', `stamp tier-${tier.key}`, el('span', 'stamp-tier', tier.label), el('span', 'stamp-pts', `+${hit.points}`)),
      el('p', 'out-name', hit.player.name),
      el('p', 'out-school', schools(hit.player)),
    );
  } else {
    $('card').classList.add('missed');
    const [title, line] = reason === 'time'
      ? ['Delay of game', 'The play clock hit zero.']
      : ['Turnover on downs', 'Three downs, no correct answer.'];
    box.replaceChildren(
      el('div', 'flag', flagSvg()),
      el('p', 'out-name', title),
      el('p', 'out-school', `${line} No points this round.`),
    );
  }

  const last = game.index === ROUNDS - 1;
  const next = el('button', 'btn go', last ? 'See your depth chart' : 'Next round');
  next.type = 'button';
  next.addEventListener('click', () => {
    if (last) return showFinal();
    game.index += 1;
    startRound();
  });
  box.append(next);
  box.hidden = false;
  next.focus();
}

function flagSvg() {
  // A thrown penalty flag: yellow cloth with a fold, weighted knot at one corner.
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 96 72');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = `
    <ellipse cx="50" cy="64" rx="36" ry="5" fill="#000" opacity=".12"/>
    <path d="M22 16 C36 8 52 22 74 12 L86 50 C66 60 48 46 30 56 Z" fill="#ffd400" stroke="#1d1c12" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M30 56 C40 50 46 40 52 34 C60 42 72 50 86 50 C66 60 48 46 30 56 Z" fill="#e8bf00" stroke="#1d1c12" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M28 24 C38 20 50 30 70 22" fill="none" stroke="#fff6b0" stroke-width="2" stroke-linecap="round" opacity=".8"/>
    <path d="M14 10 C18 12 20 14 22 16" fill="none" stroke="#1d1c12" stroke-width="2.5" stroke-linecap="round"/>
    <circle cx="12" cy="9" r="6.5" fill="#ffd400" stroke="#1d1c12" stroke-width="2.5"/>`;
  return svg;
}

// ---------- the final depth chart ----------
function showFinal() {
  show('final');
  $('roundNum').textContent = `${ROUNDS}/${ROUNDS}`;
  const box = $('final');
  const hits = game.results.filter((r) => r.player);
  const walkOns = hits.filter((r) => r.tier.key === 'walkon').length;

  const head = el('header', 'final-head',
    el('div', '', el('p', 'final-kicker', 'Final'), el('h1', 'final-title', 'Your depth chart')),
    el('div', 'final-score', el('span', 'final-num', String(game.total)), el('span', 'final-of', `of ${ROUNDS * 100}`)),
  );

  const table = el('table', 'chart');
  const thead = el('thead', '', el('tr', '', el('th', 'pos', 'Round'), ...TIERS.map((t) => el('th', `tcol tier-${t.key}`, t.short))));
  const tbody = el('tbody');
  game.results.forEach((r, i) => {
    const who = r.player
      ? el('span', 'row-name', r.player.name)
      : el('span', 'row-name none', r.reason === 'time' ? 'Delay of game' : 'Turnover on downs');
    const tr = el('tr', r.player ? '' : 'miss',
      el('td', 'pos', el('span', 'row-unit', `${i + 1} · ${r.q.unit}`), who));
    for (const t of TIERS) {
      const td = el('td', `tcol tier-${t.key}`);
      if (r.tier?.key === t.key) td.append(el('span', 'dot', String(r.points)));
      tr.append(td);
    }
    tbody.append(tr);
  });
  table.append(thead, tbody);

  const tally = TIERS.map((t) => ({ t, n: hits.filter((r) => r.tier.key === t.key).length }))
    .filter((x) => x.n)
    .map((x) => `${x.n} ${x.n === 1 ? x.t.label : x.t.plural}`)
    .join(', ');

  const again = el('button', 'btn go', 'Play again');
  again.type = 'button';
  again.addEventListener('click', newGame);

  box.replaceChildren(
    head,
    el('div', 'chart-wrap', table),
    el('p', 'final-tally', hits.length
      ? `${hits.length} of ${ROUNDS} answered: ${tally}.${walkOns ? '' : ' No walk-ons this time.'}`
      : 'No correct answers this time. The bench is deep; try again.'),
    again,
  );
  window.scrollTo({ top: 0 });
}

$('startBtn').addEventListener('click', newGame);
