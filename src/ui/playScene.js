// THE REPLAY: each answer is drawn as a pass play from a broadcast camera behind the quarterback.
// Everything lives in field coordinates (yards): x = distance from your own goal line (0–100,
// end zones at -10..0 and 100..110), y = side to side (0 is the middle), z = height.
// A simple pinhole camera turns those into screen pixels, so the field has real perspective.

const HALF = 26.65;   // half the field's width
const HASH = 6.67;    // college hash marks sit 40 feet apart
const NEAR = 1;       // don't draw anything closer to the camera than this
const FAR = 80;       // or farther than this
const CAM = { back: 10.5, h: 7 };

const TEAM = {
  o: { jersey: '#9e1b32', trim: '#ffffff', pants: '#ebe6da', stripe: '#9e1b32', sock: '#9e1b32', helmet: '#d4d7db', mark: '#9e1b32', num: '#ffffff', glove: '#f2f2f2' },
  d: { jersey: '#f4f4f1', trim: '#16294f', pants: '#16294f', stripe: '#ffffff', sock: '#16294f', helmet: '#16294f', mark: '#c9ced8', num: '#16294f', glove: '#16294f' },
};
const SKIN = ['#4a2e1c', '#5c3a24', '#7a4b2a', '#8d5524', '#a8693e', '#c68642', '#e0ac69', '#f1c27d'];
const TIER_COLOR = { starter: '#6b746d', second: '#2463a6', third: '#a8327a', walkon: '#e8590c' };

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, u) => a + (b - a) * u;
const ease = (u) => { const k = clamp(u, 0, 1); return k * k * (3 - 2 * k); };
const P = (x, y, z = 0) => ({ x, y, z });
const mix = (a, b, u) => P(lerp(a.x, b.x, u), lerp(a.y, b.y, u), lerp(a.z ?? 0, b.z ?? 0, u));

function polyline(points) {
  const segs = [];
  let len = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], l = Math.hypot(b.x - a.x, b.y - a.y);
    segs.push({ a, b, l, start: len });
    len += l;
  }
  return {
    len,
    at(dist) {
      const d = clamp(dist, 0, len);
      for (let i = 0; i < segs.length; i++) {
        const s = segs[i];
        if (d <= s.start + s.l || i === segs.length - 1) return mix(s.a, s.b, s.l ? (d - s.start) / s.l : 0);
      }
      return P(points[0].x, points[0].y);
    },
  };
}

// ---------- choreography: where everyone is at time t ----------
function routeFor(tier, los, gain, side, start) {
  const s = side;
  switch (tier) {
    case 'starter': { const c = clamp(gain, 1, 5); return [start, P(los + c, s * 11)]; }                              // slant
    case 'second': { const c = clamp(gain, 2, 12); return [start, P(los + c - 1.5, s * 16.5), P(los + c, s * 21)]; }   // out
    case 'walkon': { const c = clamp(gain, 6, 25); return [start, P(los + c, s * 13.5)]; }                           // go
    default: { const c = clamp(gain, 4, 19); return [start, P(los + Math.min(8, c - 2), s * 16), P(los + c, s * 7)]; } // post
  }
}

function buildPlay(opts) {
  const { los, gain, tier, type, side } = opts;
  const SNAP = 0.55;
  const qbStart = P(los - 5, 0), qbSet = P(los - 7.2, 0);
  const qb = (t) => (t < SNAP ? qbStart : mix(qbStart, qbSet, ease((t - SNAP) / 0.6)));

  const wrStart = P(los - 0.6, side * 16.5);
  const route = routeFor(type === 'incomplete' ? 'third' : tier, los, type === 'incomplete' ? 13 : gain, side, wrStart);
  const path = polyline(route);
  const catchPt = route[route.length - 1];
  const last = route[route.length - 2];
  const dirLen = Math.hypot(catchPt.x - last.x, catchPt.y - last.y) || 1;
  const dir = P((catchPt.x - last.x) / dirLen, (catchPt.y - last.y) / dirLen);

  const throwFrom = P(qbSet.x + 0.2, 0.35, 2.15);
  const flightDist = Math.hypot(catchPt.x - throwFrom.x, catchPt.y - throwFrom.y);
  const flight = clamp(flightDist / 20, 0.45, 1.45);
  const tCatch = type === 'penalty' ? 99 : Math.max(SNAP + path.len / 8.4, 1.25 + flight);
  const tThrow = tCatch - flight;
  const wrSpeed = path.len / (tCatch - SNAP);

  const td = type === 'td';
  const endPt = type === 'catch' || td
    ? P(Math.max(td ? 103.5 : los + gain, catchPt.x), catchPt.y * 0.72)
    : catchPt;
  const yac = polyline([catchPt, endPt]);
  const RUN = 7.4;
  const tEnd = type === 'penalty' ? 1.75 : type === 'incomplete' ? tCatch + 0.75 : tCatch + yac.len / RUN;
  const total = tEnd + (td ? 2.4 : 1.7);

  const wr = (t) => {
    if (type === 'penalty' || t < SNAP) return wrStart;
    if (t < tCatch) return path.at((t - SNAP) * wrSpeed);
    if (type === 'incomplete') { const k = Math.min(t - tCatch, 0.45) * 4; return P(catchPt.x + dir.x * k, catchPt.y + dir.y * k); }
    return yac.at((t - tCatch) * RUN);
  };
  const carrier = (t) => (t >= tCatch && type !== 'incomplete' ? wr(t) : null);

  // the ball
  const landing = P(catchPt.x + dir.x * 4.5, catchPt.y + dir.y * 4.5, 0);
  const arc = 1.1 + flightDist * 0.13;
  const ball = (t) => {
    if (type === 'penalty' || t < SNAP) return P(los - 0.2, 0, 0.2);
    if (t < SNAP + 0.22) return mix(P(los - 0.2, 0, 0.3), P(qb(t).x + 0.25, 0.3, 1.5), (t - SNAP) / 0.22);
    if (t < tThrow) { const q = qb(t); const wind = ease((t - (tThrow - 0.25)) / 0.25); return P(q.x + 0.25, 0.3 + wind * 0.1, 1.5 + wind * 0.65); }
    const to = type === 'incomplete' ? landing : P(catchPt.x, catchPt.y, 1.35);
    const flightEnd = type === 'incomplete' ? flight + 0.18 : flight;
    if (t < tThrow + flightEnd) {
      const u = (t - tThrow) / flightEnd;
      const p = mix(throwFrom, to, u);
      p.z += arc * 4 * u * (1 - u);
      return p;
    }
    if (type === 'incomplete') {
      const u = clamp((t - tThrow - flightEnd) / 0.7, 0, 1);
      return P(landing.x + dir.x * 2.4 * u, landing.y + dir.y * 2.4 * u, 0.12 + 0.7 * Math.abs(Math.sin(u * Math.PI * 2)) * (1 - u));
    }
    const c = wr(t);
    return P(c.x + 0.15, c.y + 0.25, 1.2 + jump(t));
  };
  const jump = (t) => (td && t > tEnd ? Math.abs(Math.sin((t - tEnd) * 7)) * 0.55 * (t < tEnd + 1.4 ? 1 : 0) : 0);

  // everybody else
  const after = (t) => Math.max(0, t - SNAP);
  const players = [];
  const add = (team, num, pos, pose) => players.push({ team, num, pos, pose: pose || (() => 'run') });

  add('o', 7, qb, (t) => (Math.abs(t - tThrow) < 0.22 ? 'throw' : 'run'));
  add('o', 2, (t) => { const p = wr(t); return P(p.x, p.y, jump(t)); }, (t) => (td && t > tEnd ? 'celebrate' : t >= tCatch && type !== 'incomplete' ? 'carry' : t > tCatch - 0.3 && t < tCatch + 0.15 ? 'reach' : 'run'));
  const line = (t) => (t < SNAP ? 'stance' : 'block');
  [-2, -1, 0, 1, 2].forEach((i, k) => add('o', [76, 64, 55, 68, 72][k], (t) => mix(P(los - 0.8, i * 1.3), P(los - 1.9, i * 1.4), ease(after(t) / 0.6)), line));
  add('o', 24, (t) => mix(P(los - 5, -side * 1.7), P(los + 1.5, -side * 10), ease(after(t) / 1.7)));
  add('o', 11, (t) => P(los - 0.6 + Math.min(after(t) * 7.6, 30), -side * 17.5));
  [-3.4, -1.2, 1.2, 3.4].forEach((y, k) => add('d', [90, 97, 93, 99][k], (t) => P(Math.max(los - 1.3, los + 0.9 - after(t) * 2.3), y * (1 - Math.min(after(t), 1) * 0.15)), line));

  const chase = (from, t, t0, rate, cap) => {
    const target = carrier(t) || ball(t);
    return mix(from, target, clamp((t - t0) * rate, 0, cap));
  };
  [-1, 1].forEach((s, k) => add('d', [44, 52][k], (t) => {
    const drop = mix(P(los + 5, s * 3.8), P(los + 8.5, s * 5.5), ease(after(t) / 0.9));
    return t < tThrow ? drop : chase(drop, t, tThrow, 0.35, td ? 0.55 : 0.8);
  }));
  // corner on the target: plays over the top, beaten deep on a walk-on bomb, makes the tackle otherwise
  add('d', 21, (t) => {
    if (t < SNAP + 0.15) return P(los + 6, side * 15.8);
    const w = wr(Math.max(SNAP, t - 0.25));
    const beaten = tier === 'walkon' || td;
    let ox = beaten ? -1.3 : 1.5, oy = -side * 0.6;
    if (t > tCatch && type !== 'incomplete') {
      const k = clamp((t - tCatch) / Math.max(0.3, tEnd - tCatch), 0, 1);
      if (beaten) { ox = -1.3 - (t - tCatch) * 3; oy = -side * (0.6 + (t - tCatch) * 1.5); }
      else { ox = lerp(1.5, 0.45, k); oy = lerp(-side * 0.6, -side * 0.35, k); }
      if (!beaten && t > tEnd) return P(wr(t).x + 0.45, wr(t).y - side * 0.35);
    }
    return P(w.x + ox, w.y + oy);
  });
  add('d', 26, (t) => { const w = P(los - 0.6 + Math.min(after(t) * 7.6, 30), -side * 17.5); return t < SNAP ? P(los + 6, -side * 17) : P(w.x + 1.6, w.y + side * 0.4); });
  add('d', 31, (t) => { const start = P(los + 15, -side * 4); return t < tThrow ? mix(start, P(los + 17, side * 2), ease(after(t) / 1.5)) : chase(P(los + 17, side * 2), t, tThrow, 0.4, td ? 0.5 : 0.85); });

  // penalty flag thrown in from the sideline
  const flag = type === 'penalty'
    ? (t) => { const u = clamp((t - 0.7) / 0.7, 0, 1); if (u <= 0) return null; const p = mix(P(los + 3, -HALF - 1, 2.2), P(los + 0.5, -5, 0.05), u); p.z += 2.5 * 4 * u * (1 - u); return p; }
    : null;

  const focus = (t) => {
    if (type === 'penalty' || t < tThrow) return P(qbSet.x + 1.5, 0);
    if (t < tCatch + 0.05 || type === 'incomplete') { const b = ball(t); return P(b.x, b.y); }
    const w = wr(t), k = clamp((t - tCatch) / 0.6, 0, 1);
    return P(w.x - 3.5 * k, w.y); // ease back so the ball carrier stays clear of the lower-third graphic
  };

  const losAt = (t) => (type === 'penalty' ? lerp(los, los + gain, ease((t - 1.6) / 0.6)) : los);

  return { players, ball, flag, focus, losAt, total, tEnd, tCatch, td, type, opts };
}

// ---------- drawing ----------
export function createPlayScene(canvas) {
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0, dpr = 1, hz = 0, f = 1;
  const cam = { x: 0, y: 0 };
  let play = null, t = 0, raf = 0, last = 0, done = null;

  const crowd = [];
  let seed = 7;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const CROWD = ['#9e1b32', '#ffffff', '#c9ccd1', '#6b1424', '#e9e4d8', '#9e1b32', '#2b3140'];
  for (let i = 0; i < 900; i++) crowd.push({ u: rand(), v: rand(), c: CROWD[Math.floor(rand() * CROWD.length)], a: 0.35 + rand() * 0.5 });

  // fine grass texture, laid over the turf in screen space
  const grass = document.createElement('canvas');
  grass.width = grass.height = 96;
  {
    const g = grass.getContext('2d');
    for (let i = 0; i < 1400; i++) {
      g.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.09)';
      g.fillRect(rand() * 96, rand() * 96, 1, 1 + rand() * 2);
    }
  }
  const grassPattern = ctx.createPattern(grass, 'repeat');

  function resize() {
    const r = canvas.getBoundingClientRect();
    if (!r.width) return;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = r.width; H = r.height;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    hz = H * 0.3;
    f = Math.min(((H - hz) * 6.6) / CAM.h, W * 0.62);
    if (play) draw();
  }
  new ResizeObserver(resize).observe(canvas);

  const project = (x, y, z = 0) => {
    const d = x - cam.x;
    if (d < NEAR) return null;
    return { x: W / 2 + (f * (y - cam.y)) / d, y: hz + (f * (CAM.h - z)) / d, s: f / d, d };
  };

  // a rectangle lying flat on the field, clipped to what the camera can see
  function flat(x1, x2, y1, y2, fill) {
    const a = Math.max(x1, cam.x + NEAR + 0.01), b = Math.min(x2, cam.x + FAR);
    if (b <= a) return;
    const p1 = project(a, y1), p2 = project(b, y1), p3 = project(b, y2), p4 = project(a, y2);
    ctx.fillStyle = fill;
    ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.lineTo(p3.x, p3.y); ctx.lineTo(p4.x, p4.y); ctx.closePath(); ctx.fill();
  }

  // text painted on the grass, foreshortened with the field
  function painted(text, x, y, sizeYd, facing, fill) {
    const p = project(x, y);
    if (!p || p.d < 6 || p.d > 60) return;
    const d = p.d;
    const dX = { x: (-f * (y - cam.y)) / (d * d), y: (-f * CAM.h) / (d * d) }; // screen change per yard downfield
    const dY = { x: f / d, y: 0 };                                          // screen change per yard sideways
    let R, D;
    if (facing === 'left') { R = { x: -dX.x, y: -dX.y }; D = { x: -dY.x, y: -dY.y }; }
    else if (facing === 'right') { R = dX; D = dY; }
    else { R = dY; D = { x: -dX.x, y: -dX.y }; }
    const k = sizeYd / 40;
    ctx.setTransform(dpr * R.x * k, dpr * R.y * k, dpr * D.x * k, dpr * D.y * k, dpr * p.x, dpr * p.y);
    ctx.fillStyle = fill;
    ctx.font = '900 40px "Big Shoulders Display", "Arial Narrow", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function drawStadium() {
    const sky = ctx.createLinearGradient(0, 0, 0, hz);
    sky.addColorStop(0, '#060912'); sky.addColorStop(1, '#18223a');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, hz + 1);
    // light towers
    for (const lx of [0.14, 0.86]) {
      const x = W * lx - cam.y * 2, y = hz * 0.28;
      const g = ctx.createRadialGradient(x, y, 0, x, y, H * 0.35);
      g.addColorStop(0, 'rgba(255,248,225,.55)'); g.addColorStop(1, 'rgba(255,248,225,0)');
      ctx.fillStyle = g; ctx.fillRect(x - H * 0.35, y - H * 0.35, H * 0.7, H * 0.7);
      ctx.fillStyle = '#fffbe9';
      for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) ctx.fillRect(x - 12 + i * 6.5, y - 4 + j * 5, 4.5, 3.5);
    }
    // the stands, packed
    const top = hz - H * 0.17;
    ctx.fillStyle = '#121722'; ctx.fillRect(0, top, W, hz - top);
    const span = W * 2;
    for (const c of crowd) {
      const x = ((((c.u * span - cam.y * 5) % span) + span) % span) - W / 2;
      const y = top + c.v * (hz - top - 5);
      ctx.globalAlpha = c.a; ctx.fillStyle = c.c;
      ctx.fillRect(x, y, 2.2, 2.2);
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#0c1f13'; ctx.fillRect(0, hz - 5, W, 6); // padded wall
  }

  function drawField(los) {
    ctx.fillStyle = '#1c4425'; ctx.fillRect(0, hz, W, H - hz); // sideline area
    flat(-10, 110, -HALF - 3, HALF + 3, '#22502b');
    for (let x = 0; x < 100; x += 5) flat(x, x + 5, -HALF, HALF, (x / 5) % 2 ? '#2b7234' : '#2f7a39');
    flat(-10, 0, -HALF, HALF, '#16294f');
    flat(100, 110, -HALF, HALF, '#9e1b32');
    const paint = 'rgba(247,248,242,.9)';
    for (let x = 0; x <= 100; x += 5) flat(x - (x % 50 === 0 ? 0.1 : 0.065), x + (x % 50 === 0 ? 0.1 : 0.065), -HALF, HALF, paint);
    flat(-10.1, 110.1, -HALF - 0.25, -HALF, paint);
    flat(-10.1, 110.1, HALF, HALF + 0.25, paint);
    flat(-10.1, -9.9, -HALF, HALF, paint);
    flat(109.9, 110.1, -HALF, HALF, paint);
    const x0 = Math.max(1, Math.ceil(cam.x + NEAR)), x1 = Math.min(99, Math.floor(cam.x + 45));
    for (let x = x0; x <= x1; x++) {
      if (x % 5 === 0) continue;
      for (const s of [-1, 1]) {
        flat(x - 0.05, x + 0.05, s * HASH - 0.33, s * HASH + 0.33, paint);
        flat(x - 0.05, x + 0.05, s > 0 ? HALF - 0.9 : -HALF + 0.3, s > 0 ? HALF - 0.3 : -HALF + 0.9, paint);
      }
    }
    for (let x = 10; x <= 90; x += 10) {
      const label = String(x <= 50 ? x : 100 - x);
      painted(label, x, -HALF + 10, 2.4, 'left', 'rgba(247,248,242,.88)');
      painted(label, x, HALF - 10, 2.4, 'right', 'rgba(247,248,242,.88)');
    }
    painted('DEPTH CHART', 105, 0, 6.5, 'up', '#ffffff');
    flat(los - 0.17, los + 0.17, -HALF, HALF, 'rgba(56,120,255,.9)'); // line of scrimmage
    ctx.fillStyle = grassPattern; ctx.fillRect(0, hz, W, H - hz);
    // depth haze near the horizon
    const haze = ctx.createLinearGradient(0, hz, 0, hz + (H - hz) * 0.32);
    haze.addColorStop(0, 'rgba(18,23,34,.55)'); haze.addColorStop(1, 'rgba(18,23,34,0)');
    ctx.fillStyle = haze; ctx.fillRect(0, hz, W, (H - hz) * 0.32);
  }

  // A football player, built up from the cleats: legs, pads and jersey, arms, helmet.
  // Light comes from the stadium towers above and to the right.
  function drawPlayer(pl, pos, pose, phase, moving) {
    const p = project(pos.x, pos.y, 0);
    if (!p) return;
    // players passing under the camera slide out of the shot instead of filling the frame
    const fade = clamp((H + 6 - p.y) / 30, 0, 1);
    if (fade <= 0) return;
    ctx.globalAlpha = fade;
    const s = p.s, T = TEAM[pl.team], skin = SKIN[(pl.num * 7) % SKIN.length];
    const x = p.x, by = p.y - (pos.z || 0) * s;
    const crouch = pose === 'stance' ? 0.5 : pose === 'block' ? 0.18 : 0;
    const hipY = by - (0.98 - crouch * 0.55) * s;
    const shY = by - (1.7 - crouch) * s;
    const headY = by - (1.97 - crouch) * s;
    const front = pl.team === 'd'; // the defense faces the camera

    // shadow on the turf
    ctx.fillStyle = 'rgba(0,0,0,.3)';
    ctx.beginPath(); ctx.ellipse(p.x + 0.12 * s, p.y, 0.55 * s, 0.14 * s, 0, 0, Math.PI * 2); ctx.fill();

    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    // legs: thigh in pants, shin in socks, cleats
    for (const k of [-1, 1]) {
      const ph = phase + (k > 0 ? Math.PI : 0);
      const swing = moving ? Math.sin(ph) : 0;
      const lift = moving ? Math.max(0, Math.cos(ph)) * 0.2 : 0;
      const hip = { x: x + k * 0.13 * s, y: hipY };
      let foot, knee;
      if (pose === 'stance') {
        foot = { x: x + k * 0.36 * s, y: by };
        knee = { x: x + k * 0.38 * s, y: by - 0.42 * s };
      } else {
        foot = { x: x + k * 0.15 * s + swing * 0.3 * s, y: by - lift * s };
        knee = { x: (hip.x + foot.x) / 2 + swing * 0.05 * s + k * 0.02 * s, y: (hip.y + foot.y) / 2 - lift * 0.35 * s };
      }
      ctx.strokeStyle = T.pants; ctx.lineWidth = 0.25 * s;
      ctx.beginPath(); ctx.moveTo(hip.x, hip.y); ctx.lineTo(knee.x, knee.y); ctx.stroke();
      ctx.strokeStyle = T.stripe; ctx.lineWidth = 0.05 * s;
      ctx.beginPath(); ctx.moveTo(hip.x + k * 0.1 * s, hip.y); ctx.lineTo(knee.x + k * 0.09 * s, knee.y); ctx.stroke();
      ctx.strokeStyle = T.sock; ctx.lineWidth = 0.17 * s;
      ctx.beginPath(); ctx.moveTo(knee.x, knee.y + 0.06 * s); ctx.lineTo(foot.x, foot.y - 0.08 * s); ctx.stroke();
      ctx.fillStyle = '#121212';
      ctx.beginPath(); ctx.ellipse(foot.x, foot.y - 0.05 * s, 0.13 * s, 0.07 * s, 0, 0, Math.PI * 2); ctx.fill();
    }

    // arms (drawn before the torso so the shoulders sit on top)
    const arm = (side, hx, hy) => {
      const sx = x + side * 0.42 * s, sy = shY + 0.12 * s;
      const ex = (sx + hx) / 2 + side * 0.08 * s, ey = (sy + hy) / 2;
      ctx.strokeStyle = skin; ctx.lineWidth = 0.14 * s;
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.lineTo(hx, hy); ctx.stroke();
      ctx.strokeStyle = T.jersey; ctx.lineWidth = 0.2 * s; // short sleeve
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(lerp(sx, ex, 0.45), lerp(sy, ey, 0.45)); ctx.stroke();
      ctx.fillStyle = T.glove; ctx.beginPath(); ctx.arc(hx, hy, 0.085 * s, 0, Math.PI * 2); ctx.fill();
    };
    const stride = moving ? Math.sin(phase) * 0.22 * s : 0;
    if (pose === 'stance') { arm(-1, x - 0.2 * s, by - 0.05 * s); arm(1, x + 0.45 * s, hipY + 0.2 * s); }
    else if (pose === 'block') { arm(-1, x - 0.26 * s, shY + 0.32 * s); arm(1, x + 0.26 * s, shY + 0.32 * s); }
    else if (pose === 'throw') { arm(-1, x - 0.48 * s, shY + 0.45 * s); arm(1, x + 0.3 * s, headY - 0.38 * s); }
    else if (pose === 'reach' || pose === 'celebrate') { arm(-1, x - 0.34 * s, headY - 0.5 * s); arm(1, x + 0.34 * s, headY - 0.5 * s); }
    else if (pose === 'carry') { arm(-1, x - 0.5 * s, hipY - 0.05 * s - stride * 0.4); arm(1, x + 0.18 * s, shY + 0.42 * s); }
    else { arm(-1, x - 0.5 * s, hipY + 0.02 * s - stride * 0.5); arm(1, x + 0.5 * s, hipY + 0.02 * s + stride * 0.5); }

    // torso: jersey over shoulder pads
    ctx.fillStyle = T.jersey;
    ctx.beginPath();
    ctx.moveTo(x - 0.33 * s, hipY + 0.02 * s);
    ctx.lineTo(x - 0.4 * s, shY + 0.3 * s);
    ctx.quadraticCurveTo(x - 0.56 * s, shY + 0.02 * s, x - 0.3 * s, shY - 0.04 * s);
    ctx.lineTo(x + 0.3 * s, shY - 0.04 * s);
    ctx.quadraticCurveTo(x + 0.56 * s, shY + 0.02 * s, x + 0.4 * s, shY + 0.3 * s);
    ctx.lineTo(x + 0.33 * s, hipY + 0.02 * s);
    ctx.closePath(); ctx.fill();
    const shade = ctx.createLinearGradient(x - 0.5 * s, 0, x + 0.5 * s, 0);
    shade.addColorStop(0, 'rgba(0,0,0,.26)'); shade.addColorStop(0.55, 'rgba(0,0,0,0)'); shade.addColorStop(1, 'rgba(255,255,255,.12)');
    ctx.fillStyle = shade; ctx.fill();
    ctx.fillStyle = T.trim; // shoulder stripes
    ctx.fillRect(x - 0.47 * s, shY + 0.07 * s, 0.14 * s, 0.05 * s);
    ctx.fillRect(x + 0.33 * s, shY + 0.07 * s, 0.14 * s, 0.05 * s);
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(x - 0.33 * s, hipY - 0.02 * s, 0.66 * s, 0.06 * s); // belt
    if (s > 13) {
      ctx.fillStyle = T.num; ctx.font = `800 ${Math.round(0.48 * s)}px "Big Shoulders Display", sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(String(pl.num), x, (shY + hipY) / 2 + 0.04 * s);
    }

    // neck and helmet
    ctx.fillStyle = skin; ctx.fillRect(x - 0.09 * s, headY + 0.12 * s, 0.18 * s, 0.16 * s);
    const hr = 0.27 * s;
    const shell = ctx.createRadialGradient(x + 0.09 * s, headY - 0.1 * s, hr * 0.1, x, headY, hr * 1.1);
    shell.addColorStop(0, 'rgba(255,255,255,.55)'); shell.addColorStop(0.35, T.helmet); shell.addColorStop(1, T.helmet);
    ctx.fillStyle = T.helmet; ctx.beginPath(); ctx.ellipse(x, headY, hr, hr * 1.06, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = shell; ctx.fill();
    if (front) {
      ctx.fillStyle = skin; ctx.beginPath(); ctx.ellipse(x, headY + 0.07 * s, hr * 0.55, hr * 0.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = T.mark; ctx.lineWidth = Math.max(1, 0.035 * s);
      ctx.beginPath();
      ctx.moveTo(x - 0.17 * s, headY + 0.02 * s); ctx.lineTo(x + 0.17 * s, headY + 0.02 * s);
      ctx.moveTo(x - 0.15 * s, headY + 0.12 * s); ctx.lineTo(x + 0.15 * s, headY + 0.12 * s);
      ctx.moveTo(x, headY + 0.02 * s); ctx.lineTo(x, headY + 0.22 * s);
      ctx.stroke();
    } else {
      ctx.fillStyle = T.mark; ctx.fillRect(x - 0.045 * s, headY - hr * 1.02, 0.09 * s, hr * 1.7);
    }
    ctx.globalAlpha = 1;
  }

  function drawTrail() {
    if (play.type === 'penalty') return;
    ctx.lineCap = 'round';
    for (let i = 1; i <= 7; i++) {
      const a = play.ball(Math.max(0, t - i * 0.035)), b = play.ball(Math.max(0, t - (i - 1) * 0.035));
      if (a.z < 1.7 || b.z < 1.7) continue;
      const pa = project(a.x, a.y, a.z), pb = project(b.x, b.y, b.z);
      if (!pa || !pb) continue;
      ctx.strokeStyle = `rgba(255,255,255,${0.35 * (1 - i / 8)})`;
      ctx.lineWidth = Math.max(1.5, pb.s * 0.16);
      ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y); ctx.stroke();
    }
  }

  function drawBall(b, prev) {
    const g = project(b.x, b.y, 0), p = project(b.x, b.y, b.z);
    if (!p || !g) return;
    drawTrail();
    ctx.fillStyle = 'rgba(0,0,0,.3)';
    ctx.beginPath(); ctx.ellipse(g.x, g.y, 0.2 * g.s, 0.06 * g.s, 0, 0, Math.PI * 2); ctx.fill();
    const q = prev && project(prev.x, prev.y, prev.z);
    const ang = q ? Math.atan2(p.y - q.y, p.x - q.x) : -0.4;
    const r = Math.max(3.6, 0.24 * p.s);
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(ang);
    ctx.fillStyle = '#7b3b16'; ctx.strokeStyle = 'rgba(20,10,4,.9)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.6, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(0.8, r * 0.14);
    ctx.beginPath(); ctx.moveTo(-r * 0.35, 0); ctx.lineTo(r * 0.35, 0); ctx.stroke();
    ctx.restore();
  }

  function drawFlag(pt) {
    const p = project(pt.x, pt.y, pt.z);
    if (!p) return;
    const r = Math.max(4, 0.45 * p.s);
    ctx.fillStyle = '#ffd400'; ctx.strokeStyle = '#1d1c12'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(p.x - r, p.y - r * 0.4); ctx.quadraticCurveTo(p.x, p.y - r, p.x + r, p.y - r * 0.5);
    ctx.lineTo(p.x + r * 0.8, p.y + r * 0.4); ctx.quadraticCurveTo(p.x, p.y, p.x - r * 0.9, p.y + r * 0.5); ctx.closePath(); ctx.fill(); ctx.stroke();
  }

  function drawBanner() {
    const { opts, tEnd, td, type } = play;
    const k = clamp((t - tEnd + 0.1) / 0.35, 0, 1);
    if (k <= 0) return;
    ctx.globalAlpha = k;
    if (td) {
      const pop = 1 + (1 - ease(k)) * 0.6;
      ctx.save(); ctx.translate(W / 2, H * 0.42); ctx.scale(pop, pop);
      ctx.font = `900 ${Math.round(Math.min(W * 0.16, 76))}px "Big Shoulders Display", sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 8; ctx.strokeStyle = '#0a0b0a'; ctx.strokeText('TOUCHDOWN', 0, 0);
      ctx.fillStyle = '#ffd400'; ctx.fillText('TOUCHDOWN', 0, 0);
      ctx.restore();
    }
    // lower third
    const bh = Math.max(40, H * 0.17), bw = Math.min(W - 24, 340), bx = 12, byy = H - bh - 12;
    const accent = type === 'penalty' ? '#ffd400' : type === 'incomplete' ? '#7a817b' : TIER_COLOR[opts.tier] || '#e8590c';
    ctx.fillStyle = 'rgba(10,11,10,.88)'; ctx.fillRect(bx, byy, bw, bh);
    ctx.fillStyle = accent; ctx.fillRect(bx, byy, 7, bh);
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff';
    ctx.font = `800 ${Math.round(bh * 0.46)}px "Big Shoulders Display", sans-serif`;
    ctx.fillText(opts.headline, bx + 18, byy + bh * 0.42);
    ctx.fillStyle = '#b9c0ba'; ctx.font = `600 ${Math.round(bh * 0.24)}px Archivo, sans-serif`;
    ctx.fillText(opts.subline, bx + 18, byy + bh * 0.78);
    ctx.globalAlpha = 1;
  }

  function drawBug() {
    const label = play.opts.bug;
    ctx.font = '800 15px "Big Shoulders Display", sans-serif';
    const w = ctx.measureText(label).width + 22;
    ctx.fillStyle = 'rgba(10,11,10,.85)'; ctx.fillRect(10, 10, w, 26);
    ctx.fillStyle = '#ff6b1a'; ctx.fillRect(10, 33, w, 3);
    ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(label, 21, 23.5);
  }

  function aimCamera(dt) {
    const fo = play.focus(t);
    const tx = fo.x - CAM.back, ty = fo.y * 0.55;
    const k = dt == null ? 1 : Math.min(1, dt * 2.6);
    cam.x += (tx - cam.x) * k;
    cam.y += (ty - cam.y) * k;
  }

  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    drawStadium();
    drawField(play.losAt(t));
    const items = play.players.map((pl) => {
      const pos = pl.pos(t), prev = pl.pos(Math.max(0, t - 0.05));
      return { d: pos.x, draw: () => drawPlayer(pl, pos, pl.pose(t), t * 13 + pl.num, Math.hypot(pos.x - prev.x, pos.y - prev.y) > 0.04) };
    });
    const b = play.ball(t), bp = play.ball(Math.max(0, t - 0.03));
    items.push({ d: b.x - 0.3, draw: () => drawBall(b, bp) });
    const fl = play.flag && play.flag(t);
    if (fl) items.push({ d: fl.x, draw: () => drawFlag(fl) });
    items.sort((a, c) => c.d - a.d).forEach((it) => it.draw());
    const vig = ctx.createRadialGradient(W / 2, H * 0.55, H * 0.35, W / 2, H * 0.55, Math.max(W, H) * 0.85);
    vig.addColorStop(0, 'rgba(0,0,0,0)'); vig.addColorStop(1, 'rgba(0,0,0,.38)');
    ctx.fillStyle = vig; ctx.fillRect(0, 0, W, H);
    if (play.opts.bug) drawBug();
    drawBanner();
  }

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    t += dt;
    aimCamera(dt);
    draw();
    if (t >= play.total) { finish(); return; }
    raf = requestAnimationFrame(frame);
  }

  function finish() {
    cancelAnimationFrame(raf);
    t = play.total;
    aimCamera(null);
    draw();
    const cb = done; done = null;
    cb?.();
  }

  return {
    // opts: { los, gain, tier, type: 'catch'|'td'|'incomplete'|'penalty', side, bug, headline, subline }
    play(opts) {
      cancelAnimationFrame(raf);
      resize();
      play = buildPlay(opts);
      t = 0;
      const fo = play.focus(0);
      cam.x = fo.x - CAM.back; cam.y = 0;
      return new Promise((resolve) => {
        done = resolve;
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return finish();
        last = performance.now();
        raf = requestAnimationFrame(frame);
      });
    },
    skip() { if (done) finish(); },
    // Draw the pre-snap formation without animating (used on the start screen).
    still(opts) {
      cancelAnimationFrame(raf);
      play = buildPlay(opts);
      t = 0;
      const fo = play.focus(0);
      cam.x = fo.x - CAM.back - (opts.pull || 0); cam.y = 0;
      resize();
      if (W) draw();
    },
  };
}
