import './style.css';
import { players, nicknames, questions } from './data/sample.js';
import { createMatcher } from './lib/matcher.js';
import { rarity, TIERS } from './lib/rarity.js';
import { newDrive, runPlay, spotLabel, FIELD, TOUCHBACK } from './lib/drive.js';
import { projectField, percentile, histogram, answerShare, shareLabel } from './lib/compare.js';
import { createPlayClock } from './ui/playclock.js';
import { createPlayScene } from './ui/playScene.js';
import { mountTurf } from './ui/turf.js';

const ROUNDS = Math.min(7, questions.length);
const SECONDS = 25;
const DOWNS = 3;
const ORDINAL = ['1st', '2nd', '3rd'];

const matcher = createMatcher(players, nicknames);
const $ = (id) => document.getElementById(id);
const clock = createPlayClock($('clockFace'));
const scene = createPlayScene($('replayCanvas'));
mountTurf($('turf'));
document.body.dataset.screen = 'intro';

// The start screen shows the broadcast view frozen at the snap.
const hero = createPlayScene($('heroCanvas'));
const heroShot = () => hero.still({ los: 35, gain: 12, tier: 'second', type: 'catch', side: -1, pull: 9 });
heroShot();
document.fonts?.ready.then(heroShot);

let game = null;   // { index, results: [], total, drive }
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
const show = (id) => {
  ['intro', 'play', 'final'].forEach((s) => { $(s).hidden = s !== id; });
  document.body.dataset.screen = id;
};
const yardsText = (n) => `${n} ${Math.abs(n) === 1 ? 'yard' : 'yards'}`;

// ---------- the drive tracker ----------
function renderDrive() {
  const ball = game.drive.ball;
  $('driveBall').style.left = `${((ball + 10) / 120) * 100}%`;
  $('driveSpot').textContent = spotLabel(ball);
  const tds = game.drive.tds ? ` · ${game.drive.tds} TD` : '';
  $('driveToGo').textContent = `${yardsText(FIELD - ball)} to the end zone${tds}`;
}

// ---------- game flow ----------
function newGame() {
  game = { index: 0, results: [], total: 0, drive: newDrive() };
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
  $('replay').hidden = true;
  $('clock').hidden = false;
  $('downs').hidden = false;
  $('card').classList.remove('missed');
  $('guessInput').value = '';
  say('');
  renderDowns();
  renderDrive();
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
  if (answer) return endRound({ player, points: rarity.points(answer, round.q) });

  round.downsUsed += 1;
  renderDowns();
  $('guessInput').value = '';
  if (round.downsUsed >= DOWNS) return endRound(null, 'downs');
  say(`${player.name} isn't on this depth chart. ${ORDINAL[round.downsUsed]} down.`, 'bad');
  const card = $('card');
  card.classList.remove('shake');
  void card.offsetWidth;
  card.classList.add('shake');
}

// ---------- end of a round: run the play, then show the result ----------
function endRound(hit, reason) {
  round.phase = 'over';
  cancelAnimationFrame(frame);
  $('guessForm').hidden = true;
  $('confirm').hidden = true;
  $('downs').hidden = true;
  $('clock').hidden = true;
  say('');

  const tier = hit ? rarity.tier(hit.points) : null;
  const play = runPlay(game.drive, hit ? { points: hit.points } : { miss: reason });
  const last = game.index === ROUNDS - 1;
  game.results.push({ q: round.q, player: hit?.player ?? null, points: hit?.points ?? 0, tier, reason, play });
  game.total += hit?.points ?? 0;
  $('scoreNum').textContent = game.total;
  if (!hit) $('card').classList.add('missed');

  const lines = {
    catch: [`${play.gain}-yard gain`.toUpperCase(), `${hit?.player.name} · ball on the ${spotLabel(play.to)}`],
    td: [`${hit?.player.name}`.toUpperCase(), `${yardsText(play.gain)} to the house`],
    incomplete: ['INCOMPLETE', 'Turnover on downs · no gain'],
    penalty: ['DELAY OF GAME', play.gain ? `${yardsText(-play.gain)} back · ball on the ${spotLabel(play.to)}` : 'Nowhere to back up'],
  }[play.type];

  $('replay').hidden = false;
  $('replay').scrollIntoView({ block: 'nearest' });
  scene.play({
    los: play.from,
    gain: play.gain,
    tier: tier?.key,
    type: play.type,
    side: game.index % 2 ? 1 : -1,
    bug: `RD ${game.index + 1} · ${spotLabel(play.from).toUpperCase()}`,
    headline: lines[0],
    subline: lines[1],
  }).then(() => showOutcome(hit, tier, play, reason, last));
}

function showOutcome(hit, tier, play, reason, last) {
  renderDrive();
  const box = $('outcome');
  if (hit) {
    const gained = play.td
      ? `Touchdown! ${yardsText(play.gain)} to the end zone.${last ? '' : ` New drive from your own ${TOUCHBACK}.`}`
      : `${yardsText(play.gain)} gained. Ball on the ${spotLabel(play.to)}.`;
    box.replaceChildren(
      el('div', `stamp tier-${tier.key}`, el('span', 'stamp-tier', tier.label), el('span', 'stamp-pts', `+${hit.points}`)),
      el('p', 'out-name', hit.player.name),
      el('p', 'out-school', schools(hit.player)),
      el('p', 'out-share', `${shareLabel(answerShare(round.q, hit.player.id))} would name him.`),
      el('p', `out-yards${play.td ? ' td' : ''}`, gained),
    );
  } else {
    const [title, line] = reason === 'time'
      ? ['Delay of game', play.gain ? `The play clock hit zero. ${yardsText(-play.gain)} back to the ${spotLabel(play.to)}.` : 'The play clock hit zero.']
      : ['Turnover on downs', 'Three downs, no correct answer. Incomplete, no gain.'];
    box.replaceChildren(
      el('div', 'flag', flagSvg()),
      el('p', 'out-name', title),
      el('p', 'out-school', `${line} No points this round.`),
    );
  }

  const next = el('button', 'btn go', last ? 'See your depth chart' : 'Next play');
  next.type = 'button';
  next.addEventListener('click', () => {
    if (last) return showFinal();
    game.index += 1;
    startRound();
  });
  box.append(next);
  box.hidden = false;
  next.focus({ preventScroll: true });
}

$('replay').addEventListener('click', () => scene.skip());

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
  const { tds, ball } = game.drive;
  const yards = game.results.reduce((sum, r) => sum + r.play.gain, 0);

  const head = el('header', 'final-head',
    el('div', '', el('p', 'final-kicker', 'Final'), el('h1', 'final-title', 'Your depth chart')),
    el('div', 'final-score', el('span', 'final-num', String(game.total)), el('span', 'final-of', `points of ${ROUNDS * 100}`)),
  );

  const driveLine = tds
    ? el('div', 'final-drive td', el('b', '', tds > 1 ? `${tds} touchdowns` : 'Touchdown'), el('span', '', `${yardsText(yards)} of offense`))
    : el('div', 'final-drive', el('b', '', `Drive ended on the ${spotLabel(ball)}`), el('span', '', `${yardsText(FIELD - ball)} short of the end zone`));

  const table = el('table', 'chart');
  const thead = el('thead', '', el('tr', '', el('th', 'pos', 'Play'), ...TIERS.map((t) => el('th', `tcol tier-${t.key}`, t.short))));
  const tbody = el('tbody');
  game.results.forEach((r, i) => {
    const gain = r.play.type === 'td' ? `TD, ${yardsText(r.play.gain)}`
      : r.play.type === 'catch' ? `+${yardsText(r.play.gain)}`
      : r.play.type === 'penalty' ? `Delay of game${r.play.gain ? `, ${r.play.gain} yds` : ''}`
      : 'Incomplete';
    const who = r.player
      ? el('span', 'row-name', r.player.name)
      : el('span', 'row-name none', r.reason === 'time' ? 'Delay of game' : 'Turnover on downs');
    const tr = el('tr', r.player ? '' : 'miss',
      el('td', 'pos', el('span', 'row-unit', `${i + 1} · ${r.q.unit}`), who, el('span', `row-gain${r.play.td ? ' td' : ''}`, r.player ? gain : r.play.type === 'penalty' && r.play.gain ? `${r.play.gain} yds` : 'No gain')));
    for (const t of TIERS) {
      const td = el('td', `tcol tier-${t.key}`);
      if (r.tier?.key === t.key) td.append(el('span', 'dot', String(r.points)));
      tr.append(td);
    }
    tbody.append(tr);
  });
  table.append(thead, tbody);

  // How you compare (projected crowd until real scores are collected)
  const max = ROUNDS * 100;
  const field = projectField(questions.slice(0, ROUNDS));
  const pct = percentile(field, game.total);
  const bins = histogram(field, 50, max);
  const tallest = Math.max(...bins.map((b) => b.n));
  const yourBin = Math.min(bins.length - 1, Math.floor(game.total / 50));
  const dist = el('div', 'dist', ...bins.map((b, i) => {
    const col = el('div', `dist-col${i === yourBin ? ' you' : ''}`);
    col.style.setProperty('--h', `${Math.max(3, (b.n / tallest) * 100)}%`);
    return col;
  }));
  const compare = el('section', 'compare',
    el('p', 'compare-big', el('b', '', `Better than ${pct}%`), ' of players'),
    dist,
    el('div', 'dist-axis', el('span', '', '0'), el('span', '', String(max / 2)), el('span', '', String(max))),
    el('p', 'compare-note', 'Projected from how often each answer gets named. Real player scores replace this once the game is live.'),
  );

  const SQUARE = { starter: '⬜', second: '🟦', third: '🟪', walkon: '🟧' };
  const shareText = [
    `Depth Chart 🏈 ${game.total}/${max}`,
    game.results.map((r) => (r.tier ? SQUARE[r.tier.key] : '⬛')).join(''),
    `${tds ? (tds > 1 ? `${tds} TDs · ` : 'Touchdown · ') : ''}Better than ${pct}% of players`,
  ].join('\n');
  const share = el('button', 'btn go share', 'Share result');
  share.type = 'button';
  share.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      share.textContent = 'Copied! Paste it anywhere';
    } catch {
      share.replaceWith(el('textarea', 'share-text', shareText));
    }
  });

  const tally = TIERS.map((t) => ({ t, n: hits.filter((r) => r.tier.key === t.key).length }))
    .filter((x) => x.n)
    .map((x) => `${x.n} ${x.n === 1 ? x.t.label : x.t.plural}`)
    .join(', ');

  const again = el('button', 'btn go ghost-dark', 'Play again');
  again.type = 'button';
  again.addEventListener('click', newGame);

  box.replaceChildren(
    head,
    compare,
    driveLine,
    el('div', 'chart-wrap', table),
    el('p', 'final-tally', hits.length
      ? `${hits.length} of ${ROUNDS} completed: ${tally}.`
      : 'No completions this time. The bench is deep; try again.'),
    el('div', 'final-actions', share, again),
  );
  window.scrollTo({ top: 0 });
}

$('startBtn').addEventListener('click', newGame);
