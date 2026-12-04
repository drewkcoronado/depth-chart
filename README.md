# Depth Chart

A daily college football rarity-trivia game. Seven rounds a day, a 25-second play clock each, three downs (guesses).
Every correct answer is a completed pass: rarer answers gain more yards. Go 100 yards for a touchdown.
Any correct player scores, but the rarer the name, the more points.

## Run it on your computer

1. Install [Node.js](https://nodejs.org) (the "LTS" version).
2. In a terminal, inside this folder:

   ```bash
   npm install
   npm run dev
   ```

3. Open the link it prints (usually http://localhost:5173).

`npm test` checks the name autocorrect.

## Where things live

| File | What it does |
| --- | --- |
| `src/main.js` | The game: rounds, play clock, downs, "did you mean", final depth chart |
| `src/ui/playclock.js` | The LED play clock |
| `src/ui/playScene.js` | The broadcast-camera replay of each pass play |
| `src/lib/drive.js` | Yards per answer, penalties, touchdowns |
| `src/lib/compare.js` | "Better than X% of players" chart (projected until real scores are collected) |
| `src/ui/turf.js` | The painted field in the background |
| `src/lib/matcher.js` | Autocorrect on Submit: typos, nicknames, "did you mean" |
| `src/lib/rarity.js` | Points relative to each question's answers, and depth chart tiers |
| `src/data/sample.js` | 7 sample rounds (replaced by real data in step b) |
