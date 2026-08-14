import { describe, expect, it } from 'vitest';

import {
  CLOCK_RESYNC_MS,
  elapsedRatio,
  formatCountdown,
  nextClockOffset,
  remainingMs,
} from './clock.js';

describe('décalage d’horloge', () => {
  it('adopte le premier écart observé', () => {
    expect(nextClockOffset(null, 10_000, 4_000)).toBe(6_000);
  });

  it('ignore la gigue de latence pour ne pas faire sautiller le décompte', () => {
    const drift = CLOCK_RESYNC_MS - 1;
    expect(nextClockOffset(6_000, 10_000 + drift, 4_000)).toBe(6_000);
  });

  it('se réancre quand l’écart devient visible — veille, changement d’heure', () => {
    const drift = CLOCK_RESYNC_MS + 1;
    expect(nextClockOffset(6_000, 10_000 + drift, 4_000)).toBe(6_000 + drift);
  });

  it('se réancre aussi quand l’horloge locale part en avant', () => {
    expect(nextClockOffset(0, 1_000, 20_000)).toBe(-19_000);
  });
});

describe('temps restant', () => {
  /**
   * Le cas qui justifie tout le module : une machine réglée dix minutes en
   * avance. Comparée à `Date.now()` brut, l'échéance serait déjà passée.
   */
  it('corrige une horloge locale décalée', () => {
    const serverNow = 1_000_000;
    const clientNow = serverNow + 600_000;
    const offset = nextClockOffset(null, serverNow, clientNow);
    expect(remainingMs(serverNow + 30_000, offset, clientNow)).toBe(30_000);
  });

  it('ne rend jamais de valeur négative', () => {
    expect(remainingMs(1_000, 0, 9_000)).toBe(0);
  });

  it('rend zéro sans échéance', () => {
    expect(remainingMs(null, 5_000, 0)).toBe(0);
  });

  it('suppose un décalage nul tant qu’aucun sync n’est arrivé', () => {
    expect(remainingMs(5_000, null, 2_000)).toBe(3_000);
  });
});

describe('part écoulée', () => {
  it('va de zéro à un sur la durée pleine', () => {
    expect(elapsedRatio(10_000, 8_000, 0, 2_000)).toBe(0);
    expect(elapsedRatio(10_000, 8_000, 0, 6_000)).toBe(0.5);
    expect(elapsedRatio(10_000, 8_000, 0, 10_000)).toBe(1);
  });

  it('rend zéro plutôt que de mentir quand la durée pleine est inconnue', () => {
    expect(elapsedRatio(10_000, null, 0, 6_000)).toBe(0);
    expect(elapsedRatio(null, 8_000, 0, 6_000)).toBe(0);
  });
});

describe('décompte affiché', () => {
  it('arrondit au plafond pour ne pas afficher 0:00 avant l’heure', () => {
    expect(formatCountdown(1)).toBe('0:01');
    expect(formatCountdown(9_400)).toBe('0:10');
    expect(formatCountdown(0)).toBe('0:00');
    expect(formatCountdown(65_000)).toBe('1:05');
  });
});
