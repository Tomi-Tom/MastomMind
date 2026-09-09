import { strict as assert } from 'node:assert';
import { test } from 'node:test';

import { chevauchement } from './mesurer.mjs';

test('rend 0 quand les rectangles ne se touchent pas', () => {
  assert.equal(
    chevauchement({ top: 0, bottom: 10, left: 0, right: 10 }, { top: 20, bottom: 30, left: 0, right: 10 }),
    0,
  );
});

test('retrouve l’aire mesurée par l’audit (252 × 37, soit 9203 px²)', () => {
  const bandeau = { top: 16, bottom: 57, left: 100, right: 352 };
  const tableau = { top: 20, bottom: 89, left: 100, right: 352 };
  assert.equal(chevauchement(bandeau, tableau), 252 * 37);
});
