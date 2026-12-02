// RARITY — version 1: based on a stats-based "fame score".
//
// Each correct answer carries a fame score from 0 (nobody remembers him) to 100 (Heisman, #1 pick).
// Rarity is the opposite of fame, scaled to 1–100 points.
//
// Later we can switch to "true rarity" (how often real players actually give each answer)
// by writing a different `rarity` object with the same two functions, points() and tier().
// Nothing else in the game needs to change.

export const TIERS = [
  { key: 'starter', label: 'Starter', plural: 'Starters', short: 'Starter', min: 1 },
  { key: 'second', label: '2nd String', plural: '2nd Stringers', short: '2nd', min: 26 },
  { key: 'third', label: '3rd String', plural: '3rd Stringers', short: '3rd', min: 51 },
  { key: 'walkon', label: 'Walk-On', plural: 'Walk-Ons', short: 'Walk-on', min: 76 },
];

export const fameRarity = {
  points(answer) {
    const fame = Math.max(0, Math.min(100, answer.fame));
    return Math.max(1, Math.round(100 - fame * 0.99)); // fame 100 -> 1 pt, fame 0 -> 100 pts
  },
  tier(points) {
    return [...TIERS].reverse().find((t) => points >= t.min);
  },
};

export const rarity = fameRarity;
