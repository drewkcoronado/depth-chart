// Paints the field behind the game: mowed stripes, yard lines every 5 yards,
// hash marks every yard, and sideline numbers with their little direction arrows.

const NS = 'http://www.w3.org/2000/svg';

export function mountTurf(svg) {
  function draw() {
    const W = window.innerWidth;
    const H = window.innerHeight;
    const gap = Math.round(Math.max(64, Math.min(96, W / 8))); // pixels per 5 yards
    const lines = Math.ceil(H / gap) + 2;
    const numSize = Math.round(gap * 0.62);
    const numX = Math.max(26, Math.min(W * 0.09, 90));
    const hashL = W * 0.36, hashR = W * 0.64;
    let out = `<defs>
      <filter id="grain" x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="2" stitchTiles="stitch"/>
        <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .55 0"/>
      </filter>
      <radialGradient id="light" cx="50%" cy="0%" r="95%">
        <stop offset="0" stop-color="#fff" stop-opacity=".10"/>
        <stop offset="1" stop-color="#000" stop-opacity=".28"/>
      </radialGradient>
    </defs>`;

    for (let i = -1; i < lines; i++) {
      const y = i * gap - gap * 0.4;
      out += `<rect x="0" y="${y}" width="${W}" height="${gap}" class="${i % 2 ? 'mow-a' : 'mow-b'}"/>`;
    }
    for (let i = 0; i < lines; i++) {
      const y = i * gap - gap * 0.4;
      const fieldYd = (((i + 3) % 20) + 20) % 20 * 5; // 15, 20, 25 … 95, 0, 5 …
      const goal = fieldYd === 0;
      out += `<rect x="0" y="${y - (goal ? 3 : 1.5)}" width="${W}" height="${goal ? 6 : 3}" class="paint"/>`;
      for (let k = 1; k < 5; k++) {
        const hy = y + (gap / 5) * k;
        out += `<rect x="${hashL - 7}" y="${hy - 1}" width="14" height="2" class="paint soft"/>`;
        out += `<rect x="${hashR - 7}" y="${hy - 1}" width="14" height="2" class="paint soft"/>`;
        out += `<rect x="4" y="${hy - 1}" width="12" height="2" class="paint soft"/>`;
        out += `<rect x="${W - 16}" y="${hy - 1}" width="12" height="2" class="paint soft"/>`;
      }
      if (fieldYd % 10 === 0 && !goal) {
        const label = fieldYd <= 50 ? fieldYd : 100 - fieldYd;
        const up = fieldYd < 50; // arrow points to the nearer goal line
        for (const side of ['l', 'r']) {
          const x = side === 'l' ? numX : W - numX;
          const rot = side === 'l' ? 90 : -90;
          out += `<text x="${x}" y="${y}" transform="rotate(${rot} ${x} ${y})" class="yardnum" font-size="${numSize}">${label}</text>`;
          if (label !== 50) {
            const ay = y + (up ? -1 : 1) * numSize * 1.02;
            const s = numSize * 0.16;
            out += `<polygon class="paint" points="${x - s},${ay} ${x + s},${ay} ${x},${ay + (up ? -s * 1.6 : s * 1.6)}"/>`;
          }
        }
      }
    }
    out += `<rect width="${W}" height="${H}" filter="url(#grain)" opacity=".22"/>`;
    out += `<rect width="${W}" height="${H}" fill="url(#light)"/>`;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.innerHTML = out;
  }
  draw();
  let t;
  window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(draw, 120); });
  document.fonts?.ready.then(draw);
}
