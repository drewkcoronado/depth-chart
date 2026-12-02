import './style.css';
import { players, nicknames, question } from './data/prototype.js';
import { createMatcher } from './lib/matcher.js';
import { rarity } from './lib/rarity.js';

const QUESTION_SECONDS = 25;
const MAX_GUESSES = 3;

const matcher = createMatcher(players, nicknames);
const playersById = new Map(players.map((p) => [p.id, p]));
const $ = (id) => document.getElementById(id);

let state;
let frame = 0;

function freshState() {
  return {
    phase: 'ready',        // ready -> playing -> done
    guessesLeft: MAX_GUESSES,
    guessed: [],           // player ids already tried
    deadline: 0,
    suggestions: [],
    highlight: -1,         // which dropdown row is highlighted
    selectedId: null,      // set when a dropdown row is picked
  };
}

// ---------- small DOM helpers (textContent only, never raw HTML from data) ----------
function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
}
const schoolsOf = (p) => p.schools.join(' · ');

// ---------- setup ----------
function init() {
  state = freshState();
  $('prompt').textContent = question.prompt;
  $('detail').textContent = question.detail;
  $('score').textContent = '0';
  $('startArea').hidden = false;
  $('guessForm').hidden = true;
  $('clock').hidden = true;
  $('result').hidden = true;
  $('card').classList.remove('timeup');
}

function start() {
  state.phase = 'playing';
  state.deadline = Date.now() + QUESTION_SECONDS * 1000;
  $('startArea').hidden = true;
  $('guessForm').hidden = false;
  $('clock').hidden = false;
  $('guessInput').value = '';
  setFeedback('');
  renderDowns();
  $('guessInput').focus();
  tick();
}

// ---------- timer ----------
function tick() {
  cancelAnimationFrame(frame);
  if (state.phase !== 'playing') return;
  const ms = state.deadline - Date.now();
  if (ms <= 0) return finish(null, 'time');
  const frac = ms / (QUESTION_SECONDS * 1000);
  $('clockFill').style.transform = `scaleX(${frac})`;
  $('clockNum').textContent = Math.ceil(ms / 1000);
  $('clock').classList.toggle('hurry', ms <= 5000);
  frame = requestAnimationFrame(tick);
}

// ---------- guesses ----------
function renderDowns() {
  const wrap = $('downs');
  wrap.replaceChildren();
  for (let i = 0; i < MAX_GUESSES; i++) {
    wrap.append(el('span', 'ball' + (i < state.guessesLeft ? '' : ' used')));
  }
  wrap.append(el('span', 'downs-lbl', `${state.guessesLeft} ${state.guessesLeft === 1 ? 'guess' : 'guesses'} left`));
}

function setFeedback(msg, kind = '') {
  const f = $('feedback');
  f.textContent = msg;
  f.className = 'feedback ' + kind;
}

function submitGuess() {
  if (state.phase !== 'playing') return;
  const input = $('guessInput');
  let player = state.selectedId ? playersById.get(state.selectedId) : null;

  if (!player && state.highlight >= 0) player = state.suggestions[state.highlight];
  if (!player) {
    const r = matcher.resolve(input.value);
    if (r.status === 'empty') return;
    if (r.status === 'unknown') {
      return setFeedback("We don't know a player by that name. Check the spelling (no guess used).", 'warn');
    }
    if (r.status === 'ambiguous') {
      showSuggestions(r.options);
      return setFeedback('More than one player matches. Pick one from the list.', 'warn');
    }
    player = r.player;
  }

  hideSuggestions();
  if (state.guessed.includes(player.id)) {
    return setFeedback(`You already tried ${player.name}.`, 'warn');
  }
  state.guessed.push(player.id);

  const answer = question.answers[player.id];
  if (answer) return finish({ player, points: rarity.points(answer) });

  state.guessesLeft -= 1;
  renderDowns();
  input.value = '';
  state.selectedId = null;
  if (state.guessesLeft === 0) return finish(null, 'guesses', player);
  setFeedback(`${player.name} isn't on this depth chart.`, 'bad');
  const card = $('card');
  card.classList.remove('shake');
  void card.offsetWidth; // restart the shake animation
  card.classList.add('shake');
}

// ---------- autocomplete dropdown ----------
function showSuggestions(list) {
  state.suggestions = list;
  state.highlight = -1;
  const ul = $('suggestions');
  ul.replaceChildren(
    ...list.map((p, i) => {
      const li = el('li', 'sugg');
      li.id = `sugg-${i}`;
      li.setAttribute('role', 'option');
      li.append(el('span', 'sugg-name', p.name), el('span', 'sugg-school', schoolsOf(p)));
      li.addEventListener('pointerdown', (e) => {
        e.preventDefault(); // keep focus in the input
        pick(p);
      });
      return li;
    }),
  );
  ul.hidden = list.length === 0;
  $('guessInput').setAttribute('aria-expanded', String(list.length > 0));
}

function hideSuggestions() {
  showSuggestions([]);
}

function setHighlight(i) {
  state.highlight = i;
  [...$('suggestions').children].forEach((li, j) => li.classList.toggle('active', j === i));
  $('guessInput').setAttribute('aria-activedescendant', i >= 0 ? `sugg-${i}` : '');
}

// Picking a row fills the box; pressing Guess (or Enter) submits it.
function pick(player) {
  $('guessInput').value = player.name;
  state.selectedId = player.id;
  hideSuggestions();
  setFeedback(`${player.name} (${schoolsOf(player)}). Press Guess to lock it in.`);
  $('guessInput').focus();
}

// ---------- end of question ----------
function finish(result, reason, lastWrong) {
  state.phase = 'done';
  cancelAnimationFrame(frame);
  hideSuggestions();
  $('guessForm').hidden = true;
  $('clock').hidden = true;

  const box = $('result');
  box.replaceChildren();

  if (result) {
    const tier = rarity.tier(result.points);
    $('score').textContent = result.points;
    box.append(
      el('p', 'result-head', 'Good answer'),
      tierCard(result.player, result.points, tier, true),
    );
  } else {
    $('card').classList.add('timeup');
    const msg = reason === 'time'
      ? "Time's up. 0 points."
      : `${lastWrong.name} isn't on this depth chart either. Out of guesses, 0 points.`;
    box.append(el('p', 'result-head miss', msg));
  }

  // The rarest answers on the board, excluding the one they gave
  const rarest = Object.entries(question.answers)
    .filter(([id]) => id !== result?.player.id)
    .map(([id, a]) => ({ player: playersById.get(id), points: rarity.points(a) }))
    .sort((a, b) => b.points - a.points)
    .slice(0, 5);
  box.append(el('h2', 'result-sub', 'Rarest answers you could have had'));
  const list = el('ol', 'missed');
  for (const r of rarest) list.append(tierCard(r.player, r.points, rarity.tier(r.points)));
  box.append(list);

  const total = Object.keys(question.answers).length;
  box.append(el('p', 'small', `${total} correct answers in all.`));

  const again = el('button', 'btn', 'Play again');
  again.type = 'button';
  again.addEventListener('click', () => { init(); start(); });
  box.append(again);
  box.hidden = false;
}

function tierCard(player, points, tier, big = false) {
  const row = el(big ? 'div' : 'li', `tier-row tier-${tier.key}${big ? ' big' : ''}`);
  const who = el('div', 'who');
  who.append(el('span', 'who-name', player.name), el('span', 'who-school', schoolsOf(player)));
  const badge = el('div', 'badge');
  badge.append(el('span', 'badge-tier', tier.label), el('span', 'badge-pts', `${points} pts`));
  row.append(who, badge);
  return row;
}

// ---------- wiring ----------
$('startBtn').addEventListener('click', start);
$('guessForm').addEventListener('submit', (e) => { e.preventDefault(); submitGuess(); });

$('guessInput').addEventListener('input', (e) => {
  state.selectedId = null; // typing again cancels a picked row
  showSuggestions(matcher.search(e.target.value));
  if (!e.target.value) setFeedback('');
});

$('guessInput').addEventListener('keydown', (e) => {
  const n = state.suggestions.length;
  if (e.key === 'ArrowDown' && n) { e.preventDefault(); setHighlight((state.highlight + 1) % n); }
  else if (e.key === 'ArrowUp' && n) { e.preventDefault(); setHighlight((state.highlight - 1 + n) % n); }
  else if (e.key === 'Escape') hideSuggestions();
  else if (e.key === 'Tab' && n && state.highlight >= 0) { e.preventDefault(); pick(state.suggestions[state.highlight]); }
});

$('guessInput').addEventListener('blur', () => setTimeout(hideSuggestions, 100));

init();
