// The autocorrect. Given every player in the database, it answers two questions:
//   search(text)  -> which players to show in the dropdown while typing
//   resolve(text) -> which single player the person meant when they press Enter
//
// Important: the matcher searches ALL players, not just the correct answers,
// so seeing a name in the dropdown never gives away that it's right.

import { normalize, soundKey, distance } from './normalize.js';

// How many typos we forgive, based on how much was typed.
function typoAllowance(len) {
  if (len < 3) return 0;
  if (len <= 5) return 1;
  if (len <= 10) return 2;
  return 3;
}

// Every typed word must be the start of a different word in the name ("jo bur" -> "Joe Burrow").
function wordsArePrefixes(typedWords, nameWords) {
  const used = new Set();
  return typedWords.every((t) => {
    const i = nameWords.findIndex((w, j) => !used.has(j) && w.startsWith(t));
    if (i < 0) return false;
    used.add(i);
    return true;
  });
}

// Match "quality" (lower = better):
//   0       exact name, alias or nickname
//   1.0–1.3 full name with typos          1.5–1.8 full name that sounds the same
//   2       whole words match ("burrow")  3       start of words ("burr")
//   3.5+    last name with typos ("manzeil")
const band = (q) => (q < 1 ? 0 : q < 2 ? 1 : q < 3 ? 2 : 3);

export function createMatcher(players, nicknames = {}) {
  const entries = players.map((player) => ({
    player,
    forms: [player.name, ...(player.aliases || [])].map((raw) => {
      const n = normalize(raw);
      return {
        compact: n.replace(/ /g, ''),
        sound: soundKey(n).replace(/ /g, ''),
        words: n.split(' '),
      };
    }),
  }));

  const nicknameToId = new Map(Object.entries(nicknames).map(([nick, id]) => [normalize(nick), id]));

  function rank(q) {
    const qCompact = q.replace(/ /g, '');
    const qSound = soundKey(q).replace(/ /g, '');
    const qWords = q.split(' ');
    const limit = typoAllowance(qCompact.length);
    const nickId = nicknameToId.get(q);
    const results = [];

    for (const { player, forms } of entries) {
      let best = player.id === nickId ? 0 : Infinity;
      for (const f of forms) {
        if (f.compact === qCompact) { best = 0; break; }
        if (limit && Math.abs(f.compact.length - qCompact.length) <= limit) {
          const d = distance(qCompact, f.compact);
          if (d <= limit) best = Math.min(best, 1 + d / 10);
        }
        if (limit && Math.abs(f.sound.length - qSound.length) <= limit) {
          const d = distance(qSound, f.sound);
          if (d <= limit) best = Math.min(best, 1.5 + d / 10);
        }
        if (wordsArePrefixes(qWords, f.words)) {
          best = Math.min(best, qWords.every((w) => f.words.includes(w)) ? 2 : 3);
        } else if (f.compact.startsWith(qCompact)) {
          best = Math.min(best, 3);
        }
        if (qWords.length === 1 && qCompact.length >= 4) {
          const last = f.words[f.words.length - 1];
          const d = distance(qCompact, last);
          if (d <= limit) best = Math.min(best, 3.5 + d / 10);
        }
      }
      if (best < Infinity) results.push({ player, q: best });
    }

    results.sort((a, b) => a.q - b.q || a.player.name.localeCompare(b.player.name));
    return results;
  }

  return {
    search(text, max = 6) {
      const q = normalize(text);
      if (q.replace(/ /g, '').length < 2) return [];
      return rank(q).slice(0, max).map((r) => r.player);
    },

    // Returns { status: 'ok', player } | { status: 'ambiguous', options } | { status: 'unknown' } | { status: 'empty' }
    resolve(text) {
      const q = normalize(text);
      if (!q) return { status: 'empty' };
      const r = rank(q);
      if (!r.length) return { status: 'unknown' };
      const [top, next] = r;
      const clearWinner =
        !next ||
        band(top.q) < band(next.q) ||
        (band(top.q) === 1 && next.q - top.q >= 0.2);
      if (clearWinner) return { status: 'ok', player: top.player };
      return {
        status: 'ambiguous',
        options: r.filter((x) => band(x.q) === band(top.q)).slice(0, 6).map((x) => x.player),
      };
    },
  };
}
