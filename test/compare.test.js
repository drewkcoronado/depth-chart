import { test } from 'node:test';
import assert from 'node:assert/strict';
import { projectField, percentile, histogram, answerShare } from '../src/lib/compare.js';
import { questions } from '../src/data/sample.js';

const field = projectField(questions);

test('the projected field is the same every time for the same puzzle', () => {
  assert.deepEqual(projectField(questions).slice(0, 20), field.slice(0, 20));
});

test('scores spread out sensibly', () => {
  const avg = field.reduce((a, b) => a + b, 0) / field.length;
  assert.ok(avg > 120 && avg < 350, `average ${avg}`);
  assert.ok(Math.max(...field) <= 700);
  assert.equal(percentile(field, 0) < 15, true);
  assert.equal(percentile(field, 700), 100);
});

test('histogram counts everyone once', () => {
  const bins = histogram(field, 50, 700);
  assert.equal(bins.length, 14);
  assert.equal(bins.reduce((a, b) => a + b.n, 0), field.length);
});

test('famous answers get named more than deep cuts', () => {
  const heisman = questions[0];
  assert.ok(answerShare(heisman, 'burrow-joe') > answerShare(heisman, 'weinke-chris') * 4);
});
