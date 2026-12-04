// HOW DID YOU DO COMPARED TO EVERYONE ELSE?
//
// Until the game is live and real scores are being collected, this PROJECTS a crowd of players
// from the answers' fame scores: famous answers get named a lot, deep cuts rarely, and stronger
// players dig deeper. When real scores exist, swap projectField() for the real list of totals;
// the chart and percentile code below work the same either way.

import { rarity } from './rarity.js';

// How likely a player of a given skill (0–1) is to name this answer. Skilled players go deeper.
const pull = (fame, skill) => Math.exp((fame - 100) / (20 + skill * 46));

// Roughly what share of correct answers to this question would be this player.
export function answerShare(question, id) {
  const all = Object.values(question.answers);
  const total = all.reduce((sum, a) => sum + pull(a.fame, 0.35), 0);
  return pull(question.answers[id].fame, 0.35) / total;
}

export function shareLabel(share) {
  const pct = share * 100;
  if (pct < 1) return 'Fewer than 1 in 100 players';
  return `About ${Math.round(pct)}% of players`;
}

function seededRandom(text) {
  let seed = 0;
  for (const ch of text) seed = (seed * 31 + ch.charCodeAt(0)) % 2147483647;
  seed = seed || 1;
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

export function projectField(questions, count = 4000) {
  const rand = seededRandom(questions.map((q) => q.id).join('|'));
  const pools = questions.map((q) => Object.values(q.answers).map((a) => ({ fame: a.fame, points: rarity.points(a, q) })));
  const totals = [];
  for (let i = 0; i < count; i++) {
    const skill = Math.pow(rand(), 1.3);
    let total = 0;
    for (const pool of pools) {
      if (rand() > 0.68 + skill * 0.3) continue; // missed the round
      const weights = pool.map((a) => pull(a.fame, skill));
      let r = rand() * weights.reduce((x, y) => x + y, 0);
      let k = 0;
      while ((r -= weights[k]) > 0 && k < pool.length - 1) k++;
      total += pool[k].points;
    }
    totals.push(total);
  }
  return totals;
}

// Share of the field you beat (ties count half), 0–100.
export function percentile(field, score) {
  let below = 0, tied = 0;
  for (const s of field) { if (s < score) below++; else if (s === score) tied++; }
  return Math.round(((below + tied / 2) / field.length) * 100);
}

export function histogram(field, bin, max) {
  const bins = Array.from({ length: Math.ceil(max / bin) }, (_, i) => ({ from: i * bin, to: (i + 1) * bin, n: 0 }));
  for (const s of field) bins[Math.min(bins.length - 1, Math.floor(s / bin))].n++;
  return bins;
}
