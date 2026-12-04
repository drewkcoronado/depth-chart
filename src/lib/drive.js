// THE DRIVE: every round is one pass play. Start on your own goal line, 100 yards to a touchdown.
// Yards gained come from the answer's rarity points, so rarer answers go deeper.

export const FIELD = 100;
export const TOUCHBACK = 25; // a new drive after a touchdown starts at your own 25

export function yardsFor(points) {
  return Math.max(1, Math.round(points / 4)); // 100 pts -> 25 yards, a Starter -> a yard or a few
}

// "Own 22", "Midfield", "Opp 34"
export function spotLabel(ball) {
  if (ball === 50) return 'Midfield';
  return ball < 50 ? `Own ${ball}` : `Opp ${FIELD - ball}`;
}

export function newDrive() {
  return { ball: 0, tds: 0 };
}

// Applies one round's result to the drive and describes the play for the replay.
// outcome: { points } for a correct answer, or { miss: 'downs' | 'time' }
export function runPlay(drive, outcome) {
  const from = drive.ball;
  if (outcome.miss === 'downs') {
    return { type: 'incomplete', from, gain: 0, to: from, td: false };
  }
  if (outcome.miss === 'time') {
    // Delay of game: 5 yards, or half the distance to the goal when that's shorter.
    const penalty = Math.min(5, Math.floor(from / 2));
    drive.ball = from - penalty;
    return { type: 'penalty', from, gain: penalty ? -penalty : 0, to: drive.ball, td: false };
  }
  const yards = yardsFor(outcome.points);
  if (from + yards >= FIELD) {
    drive.tds += 1;
    drive.ball = TOUCHBACK;
    return { type: 'td', from, gain: FIELD - from, to: FIELD, td: true, nextDrive: TOUCHBACK };
  }
  drive.ball = from + yards;
  return { type: 'catch', from, gain: yards, to: drive.ball, td: false };
}
