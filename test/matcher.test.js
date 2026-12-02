// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMatcher } from '../src/lib/matcher.js';
import { players, nicknames } from '../src/data/prototype.js';

const m = createMatcher(players, nicknames);
const resolved = (text) => {
  const r = m.resolve(text);
  return r.status === 'ok' ? r.player.name : r.status;
};

test('forgives typos, punctuation and spelling-by-ear', () => {
  assert.equal(resolved('bo nicks'), 'Bo Nix');
  assert.equal(resolved('joe buro'), 'Joe Burrow');
  assert.equal(resolved('a.j. mccarron'), 'AJ McCarron');
  assert.equal(resolved('Tua Tagovailo'), 'Tua Tagovailoa');
  assert.equal(resolved('andre woodson'), 'André Woodson');
  assert.equal(resolved('manzeil'), 'Johnny Manziel');
  assert.equal(resolved('matt stafford'), 'Matthew Stafford');
});

test('understands nicknames', () => {
  assert.equal(resolved('Johnny Football'), 'Johnny Manziel');
  assert.equal(resolved('famous jameis'), 'Jameis Winston');
});

test('last name alone works when it is unique', () => {
  assert.equal(resolved('burrow'), 'Joe Burrow');
  assert.equal(resolved('Mettenberger'), 'Zach Mettenberger');
});

test('same-name players are not guessed for you', () => {
  const r = m.resolve('josh allen');
  assert.equal(r.status, 'ambiguous');
  assert.equal(r.options.length, 2);
});

test('nonsense is unknown', () => {
  assert.equal(resolved('zzqx'), 'unknown');
});

test('dropdown only shows names that match what was typed', () => {
  const names = m.search('ja').map((p) => p.name);
  assert.ok(names.length > 0);
  for (const n of names) assert.match(n.toLowerCase(), /(^|[\s])ja/);
  assert.deepEqual(m.search('j'), []); // one letter shows nothing
});
