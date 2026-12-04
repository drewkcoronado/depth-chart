// RARITY — version 1: based on a stats-based "fame score".
//
// Each correct answer carries a fame score from 0 (nobody remembers him) to 100 (Heisman, #1 pick).
// Points are RELATIVE to the other answers to the same question: the most famous answer is worth
// about 1 point and the deepest cut about 100, so every round pays out on the same scale.
// (60% from where the answer ranks among that question's answers, 40% from its raw fame.)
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
  points(answer, question) {
    const fame = Math.max(0, Math.min(100, answer.fame));
    const fames = Object.values(question.answers).map((a) => a.fame);
    const moreFamous = fames.filter((f) => f > fame).length;
    const tied = fames.filter((f) => f === fame).length;
    const rank = fames.length > 1 ? (moreFamous + (tied - 1) / 2) / (fames.length - 1) : 1; // 0 = most famous
    const rankScore = 1 + 99 * rank;
    const fameScore = 100 - fame * 0.99;
    return Math.max(1, Math.min(100, Math.round(rankScore * 0.6 + fameScore * 0.4)));
  },
  tier(points) {
    return [...TIERS].reverse().find((t) => points >= t.min);
  },
};

export const rarity = fameRarity;
