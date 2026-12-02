// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMatcher } from '../src/lib/matcher.js';
import { players, nicknames } from '../src/data/sample.js';

const m = createMatcher(players, nicknames);
const exact = (text) => { const r = m.resolve(text); return r.status === 'exact' ? r.player.name : r.status; };
const suggests = (text) => { const r = m.resolve(text); return r.status === 'suggest' ? r.options.map((p) => p.name) : r.status; };

test('exact names count straight away, ignoring case and punctuation', () => {
  assert.equal(exact('joe burrow'), 'Joe Burrow');
  assert.equal(exact('a.j. mccarron'), 'AJ McCarron');
  assert.equal(exact('Andre Woodson'), 'André Woodson');
  assert.equal(exact('cj stroud'), 'C.J. Stroud');
  assert.equal(exact('rg3'), 'Robert Griffin III');
  assert.equal(exact('Marvin Harrison'), 'Marvin Harrison Jr.');
});

test('typos and sound-alikes ask "did you mean"', () => {
  assert.deepEqual(suggests('bo nicks'), ['Bo Nix']);
  assert.deepEqual(suggests('joe buro'), ['Joe Burrow']);
  assert.deepEqual(suggests('Tua Tagovailo'), ['Tua Tagovailoa']);
  assert.deepEqual(suggests('manzeil'), ['Johnny Manziel']);
  assert.deepEqual(suggests('Mettenberger'), ['Zach Mettenberger']);
});

test('nicknames ask "did you mean"', () => {
  assert.deepEqual(suggests('Johnny Football'), ['Johnny Manziel']);
  assert.deepEqual(suggests('megatron'), ['Calvin Johnson']);
});

test('same-name players ask which one', () => {
  assert.deepEqual(suggests('josh allen'), ['Josh Allen', 'Josh Allen']);
});

test('nonsense and tiny inputs are unknown', () => {
  assert.equal(exact('zzqx'), 'unknown');
  assert.equal(exact('jo'), 'unknown');
  assert.equal(exact('   '), 'empty');
});
