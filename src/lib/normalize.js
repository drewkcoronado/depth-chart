// Turns whatever the player typed into a clean, comparable form.
// "A.J. McCarron Jr." -> "aj mccarron"   ·   "José" -> "jose"

const SUFFIXES = new Set(['jr', 'sr', 'ii', 'iii', 'iv', 'v']);

export function normalize(text) {
  return String(text)
    .normalize('NFD').replace(/[̀-ͯ]/g, '') // strip accents
    .toLowerCase()
    .replace(/['’`.]/g, '')                            // D'Andre -> dandre, A.J. -> aj
    .replace(/[^a-z0-9]+/g, ' ')                       // hyphens, commas etc. become spaces
    .trim()
    .split(' ')
    .filter((t) => t && !SUFFIXES.has(t))
    .join(' ');
}

// A rough "sounds like" key so spelling-by-ear still matches: "bo nicks" and "bo nix" -> "bo nix".
export function soundKey(normalized) {
  return normalized
    .replace(/ph/g, 'f')
    .replace(/wh/g, 'w')
    .replace(/ck/g, 'k')
    .replace(/c(?=[eiy])/g, 's')
    .replace(/c/g, 'k')
    .replace(/q/g, 'k')
    .replace(/ks/g, 'x')
    .replace(/z/g, 's')
    .replace(/y/g, 'i')
    .replace(/(ei|ie|ee)\b/g, 'i')
    .replace(/([a-z])\1+/g, '$1'); // "kelley" ~ "kelly", "mallett" ~ "malet"
}

// Typo distance: how many single-letter edits (add, remove, change, swap two neighbours)
// turn one string into the other. "manzeil" -> "manziel" = 1.
export function distance(a, b) {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev2 = null;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        v = Math.min(v, prev2[j - 2] + 1);
      }
      cur[j] = v;
    }
    prev2 = prev;
    prev = cur;
  }
  return prev[n];
}
