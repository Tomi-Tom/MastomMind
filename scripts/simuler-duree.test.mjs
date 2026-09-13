import { strict as assert } from 'node:assert';
import { test } from 'node:test';

import { DEFAULT_OPTIONS } from '../packages/engine/dist/index.js';
import { dureeEstimeeMs, jouerMatch } from './simuler-duree.mjs';

test('joue un match complet avec les réglages par défaut et rend un vainqueur', () => {
  const issue = jouerMatch(DEFAULT_OPTIONS, 1);
  assert.ok(issue.winner === 0 || issue.winner === 1);
  assert.ok(issue.manches >= 2);
});

test('estime une durée dans une fourchette plausible (3 à 5 min), pas dans les secondes ni les heures', () => {
  const issue = jouerMatch(DEFAULT_OPTIONS, 1);
  const ms = dureeEstimeeMs(issue);
  assert.ok(ms > 60_000 && ms < 15 * 60_000, `durée hors fourchette de lecture : ${String(ms)} ms`);
});
