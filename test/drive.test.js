import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newDrive, runPlay, yardsFor, spotLabel } from '../src/lib/drive.js';

test('rarer answers gain more yards', () => {
  assert.equal(yardsFor(100), 25);
  assert.equal(yardsFor(76), 19);
  assert.equal(yardsFor(3), 1);
});

test('a drive reaches the end zone and restarts at the 25', () => {
  const d = newDrive();
  for (let i = 0; i < 4; i++) runPlay(d, { points: 100 });
  assert.equal(d.tds, 1);
  assert.equal(d.ball, 25);
});

test('delay of game is 5 yards, or half the distance near your own goal', () => {
  const d = { ball: 30, tds: 0 };
  assert.equal(runPlay(d, { miss: 'time' }).gain, -5);
  const e = { ball: 6, tds: 0 };
  assert.equal(runPlay(e, { miss: 'time' }).gain, -3);
  const z = { ball: 0, tds: 0 };
  assert.equal(runPlay(z, { miss: 'time' }).gain, 0);
});

test('incomplete pass gains nothing; spots read like a broadcast', () => {
  const d = { ball: 40, tds: 0 };
  assert.equal(runPlay(d, { miss: 'downs' }).to, 40);
  assert.equal(spotLabel(22), 'Own 22');
  assert.equal(spotLabel(50), 'Midfield');
  assert.equal(spotLabel(66), 'Opp 34');
});
