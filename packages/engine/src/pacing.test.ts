/**
 * Le tempo partagé : l'ordre de la révélation est une information.
 *
 * Pions, puis pastilles, puis chiffres. L'audit du 13 novembre a vu « 2 · 2 »
 * lisible à 85 ms, avant même le deuxième pion (P2-6) : ce fichier fixe
 * l'ordre que le client doit suivre.
 */

import { describe, expect, it } from 'vitest';

import { eventHoldMs, narrationMs, PACE, revealSchedule } from './pacing.js';
import type { GameEvent } from './types.js';

describe('revealSchedule', () => {
  for (const colonnes of [3, 4, 5, 6]) {
    it(`${String(colonnes)} colonnes : pions, puis pastilles, puis chiffres`, () => {
      const schedule = revealSchedule(colonnes);
      expect(schedule.pegsAt).toHaveLength(colonnes);
      expect(schedule.marksAt).toHaveLength(colonnes);
      const lastPeg = schedule.pegsAt.at(-1) ?? 0;
      const firstMark = schedule.marksAt[0] ?? 0;
      const lastMark = schedule.marksAt.at(-1) ?? 0;
      // La première pastille attend que le dernier pion ait eu son pas.
      expect(firstMark).toBeGreaterThanOrEqual(lastPeg + PACE.pegStepMs);
      // Les chiffres viennent après la dernière pastille, jamais avant.
      expect(schedule.countAt).toBeGreaterThan(lastMark);
      expect(schedule.settledMs).toBeGreaterThan(schedule.countAt);
      expect(schedule.holdMs).toBe(schedule.settledMs + PACE.guessReadMs);
    });
  }

  it('4 colonnes : les chiffres à 590 ms, soit au moins 280 + 4 × 55 ms (test de l’audit)', () => {
    const schedule = revealSchedule(4);
    expect(schedule.countAt).toBeGreaterThanOrEqual(280 + 4 * 55);
    expect(schedule.countAt).toBe(590);
  });
});

describe('eventHoldMs et narrationMs', () => {
  it('une proposition tient le temps de sa révélation, puis de sa lecture', () => {
    const event: GameEvent = { type: 'guess-made', seat: 0, guess: [0, 1, 2, 3], mark: { exact: 1, colour: 1 }, index: 0 };
    expect(eventHoldMs(event, 4)).toBe(revealSchedule(4).holdMs);
  });

  it('un lot se raconte en la somme de ses battements', () => {
    const events: GameEvent[] = [
      { type: 'guess-made', seat: 0, guess: [0, 1, 2, 3], mark: { exact: 4, colour: 0 }, index: 3 },
      { type: 'code-cracked', seat: 0, attempts: 4 },
      { type: 'round-over', round: 1, winner: 0, codes: [[0, 1, 2, 3], [3, 2, 1, 0]] },
    ];
    expect(narrationMs(events, 4)).toBe(revealSchedule(4).holdMs + PACE.codeCrackedMs + PACE.roundOverMs);
    expect(narrationMs([], 4)).toBe(0);
  });
});
