# Depth Chart

A daily college football rarity-trivia game. Five questions a day, 25 seconds each, three guesses.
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
| `src/main.js` | The game screen: timer, guesses, results |
| `src/lib/matcher.js` | Autocorrect: typos, nicknames, the dropdown |
| `src/lib/rarity.js` | Turns fame into points and depth chart tiers |
| `src/data/prototype.js` | The sample question (replaced by real data in step b) |
