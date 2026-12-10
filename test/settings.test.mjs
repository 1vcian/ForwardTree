// Unit tests for the settings: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULTS, clean } from '../src/settings.js';

test('nothing stored gives the defaults', () => {
  assert.deepEqual(clean(undefined), DEFAULTS);
  assert.deepEqual(clean('nonsense'), DEFAULTS);
  assert.deepEqual(clean({}), DEFAULTS);
});

test('valid values are kept', () => {
  const mine = {
    theme: 'dark',
    accent: '#3B82F6',
    layout: 'list',
    density: 'compact',
    icons: false,
    time: false,
    seconds: false,
    address: true,
    sort: 'title',
    depth: 'next',
    keys: { down: 'j', up: 'k', open: 'l', tab: 'o' },
  };
  assert.deepEqual(clean(mine), { ...mine, accent: '#3b82f6' });
});

test('invalid values fall back one by one, unknown settings are dropped', () => {
  const cleaned = clean({ theme: 'neon', accent: 'red', icons: 'yes', sort: 'newest', telemetry: true });
  assert.equal(cleaned.theme, 'system');
  assert.equal(cleaned.accent, DEFAULTS.accent);
  assert.equal(cleaned.icons, true);
  assert.equal(cleaned.sort, 'newest');
  assert.ok(!('telemetry' in cleaned));
});

test('popup keys must be complete, distinct and not reserved', () => {
  const keys = (given) => clean({ keys: given }).keys;
  assert.deepEqual(keys({ down: 'j' }), DEFAULTS.keys, 'incomplete');
  assert.deepEqual(keys({ down: 'j', up: 'j', open: 'l', tab: 'o' }), DEFAULTS.keys, 'the same key twice');
  assert.deepEqual(keys({ down: 'j', up: 'k', open: 'Enter', tab: 'o' }), DEFAULTS.keys, 'Enter is fixed');
  assert.deepEqual(keys({ down: 'j', up: 'k', open: 'l', tab: 'o' }), { down: 'j', up: 'k', open: 'l', tab: 'o' });
});
