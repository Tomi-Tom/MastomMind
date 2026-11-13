/**
 * La révélation d'une proposition, vue par l'écran : pions, puis pastilles,
 * puis chiffres. L'audit du 13 novembre lisait « 2 · 2 » à 85 ms, avant le
 * deuxième pion ; ces tests tiennent l'ordre, à toutes les largeurs et à tous
 * les tempos.
 */

import { describe, expect, it } from 'vitest';

import { PACE, revealSchedule } from '@mastommind/engine';

import { REDUCED_TEMPO } from '../anim/tokens.js';
import { revelation } from './tempo.js';

describe('revelation', () => {
  it('reprend tels quels les instants du moteur au tempo plein', () => {
    const r = revelation(4);
    const s = revealSchedule(4);
    expect(r.pegsAt).toEqual(s.pegsAt);
    expect(r.marksAt).toEqual(s.marksAt);
    expect(r.countAt).toBe(590);
    expect(r.countPopMs).toBe(PACE.countPopMs);
    expect(r.settledMs).toBe(750);
  });

  it.each([3, 4, 5, 6])('à %i colonnes : pions, puis pastilles, puis chiffres', (colonnes) => {
    for (const tempo of [1, REDUCED_TEMPO]) {
      const r = revelation(colonnes, tempo);
      expect(r.pegsAt).toHaveLength(colonnes);
      expect(r.marksAt).toHaveLength(colonnes);
      const dernierPion = Math.max(...r.pegsAt);
      const premiere = Math.min(...r.marksAt);
      const derniere = Math.max(...r.marksAt);
      expect(premiere).toBeGreaterThan(dernierPion);
      expect(r.countAt).toBeGreaterThan(derniere);
      // Strictement croissants : on lit dans le sens de la lecture.
      expect([...r.pegsAt].sort((a, b) => a - b)).toEqual(r.pegsAt);
      expect([...r.marksAt].sort((a, b) => a - b)).toEqual(r.marksAt);
    }
  });

  it('comprime tout du même facteur en mouvement réduit, sans changer l’ordre', () => {
    const plein = revelation(4);
    const reduit = revelation(4, REDUCED_TEMPO);
    expect(reduit.countAt).toBe(Math.round(plein.countAt * REDUCED_TEMPO));
    expect(reduit.marksAt[0]).toBe(Math.round((plein.marksAt[0] ?? 0) * REDUCED_TEMPO));
    expect(reduit.countPopMs).toBe(Math.round(PACE.countPopMs * REDUCED_TEMPO));
  });
});
