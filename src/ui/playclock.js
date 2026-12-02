// The stadium play clock: two seven-segment LED digits drawn in SVG.
// Unlit segments stay faintly visible, like a real LED board.

const W = 50, H = 90, T = 10, GAP = 1.6;
const DIGITS = ['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'acdefg', 'abc', 'abcdefg', 'abcdfg'];

const hseg = (cy) => {
  const x1 = T / 2 + GAP, x2 = W - T / 2 - GAP, h = T / 2;
  return `${x1},${cy} ${x1 + h},${cy - h} ${x2 - h},${cy - h} ${x2},${cy} ${x2 - h},${cy + h} ${x1 + h},${cy + h}`;
};
const vseg = (cx, top, bottom) => {
  const y1 = top + GAP, y2 = bottom - GAP, h = T / 2;
  return `${cx},${y1} ${cx + h},${y1 + h} ${cx + h},${y2 - h} ${cx},${y2} ${cx - h},${y2 - h} ${cx - h},${y1 + h}`;
};
const SEGMENTS = {
  a: hseg(T / 2), g: hseg(H / 2), d: hseg(H - T / 2),
  f: vseg(T / 2, T / 2, H / 2), b: vseg(W - T / 2, T / 2, H / 2),
  e: vseg(T / 2, H / 2, H - T / 2), c: vseg(W - T / 2, H / 2, H - T / 2),
};

function digitSvg(x) {
  return `<g transform="translate(${x} 0) skewX(-7)">${Object.entries(SEGMENTS)
    .map(([k, pts]) => `<polygon data-s="${k}" points="${pts}"/>`).join('')}</g>`;
}

export function createPlayClock(container) {
  container.innerHTML = `<svg viewBox="-4 0 128 ${H}" role="img" aria-label="Play clock">${digitSvg(8)}${digitSvg(70)}</svg>`;
  const svg = container.firstElementChild;
  const [tens, ones] = svg.querySelectorAll('g');
  let last = null;

  const light = (g, d) => {
    const on = d == null ? '' : DIGITS[d];
    g.querySelectorAll('polygon').forEach((p) => p.classList.toggle('on', on.includes(p.dataset.s)));
  };

  return {
    set(seconds) {
      if (seconds === last) return;
      last = seconds;
      const n = Math.max(0, Math.min(99, seconds));
      light(tens, n >= 10 ? Math.floor(n / 10) : null); // a real clock blanks the leading zero
      light(ones, n % 10);
      svg.setAttribute('aria-label', `Play clock: ${n} seconds`);
    },
  };
}
