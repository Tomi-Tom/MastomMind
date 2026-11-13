/**
 * Le robot : un marquage rapide fidèle, trois niveaux qui raisonnent plus ou
 * moins bien, et une réflexion d'humain.
 *
 * Les seuils de ce fichier sont ceux de l'audit du 13 novembre (P1-2) : en
 * 4 × 6, « joueur » casse en 5,5 à 6,5 essais, « redoutable » reste près de
 * l'optimum, « débutant » est nettement en dessous ; et une manche de
 * « joueur » dure de 60 à 120 s, au lieu de 4 s.
 */

import { describe, expect, it } from 'vitest';

import {
  BOT_LEVELS,
  BOT_PROFILES,
  botThinkMs,
  chooseAction,
  chooseGuess,
  createMemory,
  decodeCandidate,
  packedMark,
  type BotLevel,
  type BotMemory,
} from './bot.js';
import { createGame, sanitizeOptions } from './game.js';
import { mark } from './mark.js';
import { BOT_PACE, revealSchedule } from './pacing.js';
import { createSeededRng } from './rng.js';
import { randomCode } from './rules.js';
import type { Attempt, RoomOptions } from './types.js';
import { viewFor, type GameView } from './views.js';

/** Une vue de décodeur réduite à ce que le robot lit. */
function decoderView(options: RoomOptions, attempts: Attempt[]): GameView {
  const state = createGame({ options }, createSeededRng(1));
  return {
    ...viewFor(state, 0),
    phase: 'guessing',
    canSubmitCode: false,
    canGuess: true,
    canReady: false,
    myAttempts: attempts,
  };
}

/** Une manche de décodage : essais et temps de réflexion cumulé. */
function crack(options: RoomOptions, level: BotLevel, seed: number) {
  const rng = createSeededRng(seed);
  const code = randomCode(options, rng);
  const attempts: Attempt[] = [];
  let memory: BotMemory | undefined;
  let ms = 0;
  for (let index = 0; index < options.essais; index += 1) {
    const view = decoderView(options, attempts);
    const thought = botThinkMs(view, rng, level, memory);
    ms += thought.ms + revealSchedule(options.colonnes).holdMs;
    const step = chooseGuess(view, rng, thought.memory ?? memory, level);
    memory = step.memory;
    // Jamais deux fois la même proposition, même distrait.
    expect(attempts.some((a) => a.guess.join() === step.guess.join())).toBe(false);
    const result = mark(code, step.guess);
    attempts.push({ guess: step.guess, mark: result });
    if (result.exact === options.colonnes) return { cracked: true, tries: index + 1, ms };
  }
  return { cracked: false, tries: options.essais, ms };
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
}

describe('marquage rapide du robot', () => {
  it('rend exactement `mark` sur tout l’espace 4 × 6 (1 296² couples)', () => {
    const options = sanitizeOptions({ colonnes: 4, couleurs: 6, doublons: true });
    const all = createMemory(options).candidates.map((value) => decodeCandidate(value, options));
    const counts = new Int8Array(16);
    let mismatches = 0;
    for (const code of all) {
      for (const guess of all) {
        const slow = mark(code, guess);
        if (packedMark(code, guess, counts) !== slow.exact * 16 + slow.colour) mismatches += 1;
      }
    }
    expect(mismatches).toBe(0);
  }, 60_000);

  it('rend exactement `mark` sur 200 000 couples tirés en 6 × 8', () => {
    const options = sanitizeOptions({ colonnes: 6, couleurs: 8 });
    const rng = createSeededRng(68);
    const counts = new Int8Array(16);
    let mismatches = 0;
    for (let index = 0; index < 200_000; index += 1) {
      const code = randomCode(options, rng);
      const guess = randomCode(options, rng);
      const slow = mark(code, guess);
      if (packedMark(code, guess, counts) !== slow.exact * 16 + slow.colour) mismatches += 1;
    }
    expect(mismatches).toBe(0);
  }, 60_000);
});

describe('les trois niveaux', () => {
  const options = sanitizeOptions({});
  const ROUNDS = 150;
  const outcomes = Object.fromEntries(
    BOT_LEVELS.map((level) => [
      level,
      Array.from({ length: ROUNDS }, (_, index) => crack(options, level, 1_000 + index)),
    ]),
  ) as Record<BotLevel, ReturnType<typeof crack>[]>;
  const meanTries = (level: BotLevel) =>
    outcomes[level].reduce((sum, run) => sum + run.tries, 0) / ROUNDS;

  it('redoutable reste près de l’optimum : 4,2 à 5 essais en 4 × 6, jamais d’échec', () => {
    expect(meanTries('redoutable')).toBeGreaterThan(4.2);
    expect(meanTries('redoutable')).toBeLessThan(5);
    expect(outcomes.redoutable.every((run) => run.cracked)).toBe(true);
  });

  it('joueur casse en 5,5 à 6,5 essais, comme un humain qui raisonne à la main', () => {
    expect(meanTries('joueur')).toBeGreaterThanOrEqual(5.5);
    expect(meanTries('joueur')).toBeLessThanOrEqual(6.5);
  });

  it('débutant fait nettement moins bien que joueur', () => {
    expect(meanTries('debutant')).toBeGreaterThan(meanTries('joueur') + 0.5);
  });

  it('une manche de « joueur » dure de 60 à 120 s de médiane, et non plus 4 s', () => {
    const times = outcomes.joueur.filter((run) => run.cracked).map((run) => run.ms);
    expect(median(times)).toBeGreaterThanOrEqual(60_000);
    expect(median(times)).toBeLessThanOrEqual(120_000);
  });

  it('chaque niveau a son profil, et seul redoutable raisonne sans faille', () => {
    expect(BOT_PROFILES.redoutable).toMatchObject({ forget: 0, slip: 0 });
    expect(BOT_PROFILES.joueur.forget).toBeGreaterThan(0);
    expect(BOT_PROFILES.debutant.slip).toBeGreaterThan(BOT_PROFILES.joueur.slip);
  });

  it('par défaut, chooseAction joue comme avant (redoutable), à graine égale', () => {
    const view = decoderView(options, []);
    const a = chooseAction(view, createSeededRng(5));
    const b = chooseAction(view, createSeededRng(5), undefined, 'redoutable');
    expect(a.action).toEqual(b.action);
  });
});

describe('la réflexion', () => {
  const options = sanitizeOptions({});

  it('reste entre 8 et 40 s pour une proposition, à tout niveau', () => {
    const rng = createSeededRng(9);
    for (const level of BOT_LEVELS) {
      for (let index = 0; index < 300; index += 1) {
        const { ms } = botThinkMs(decoderView(options, []), rng, level);
        expect(ms).toBeGreaterThanOrEqual(BOT_PACE.guessMinMs);
        expect(ms).toBeLessThanOrEqual(BOT_PACE.guessMaxMs);
      }
    }
  });

  it('est plus longue quand il reste beaucoup de candidats que quand il en reste un', () => {
    const rng = createSeededRng(10);
    const code = [0, 1, 2, 3];
    // Une marque pauvre (beaucoup de candidats) contre une marque qui ne laisse que le code.
    const vague: Attempt[] = [{ guess: [4, 4, 5, 5], mark: mark(code, [4, 4, 5, 5]) }];
    const sharp: Attempt[] = [
      { guess: [0, 1, 2, 4], mark: mark(code, [0, 1, 2, 4]) },
      { guess: [0, 1, 3, 2], mark: mark(code, [0, 1, 3, 2]) },
      { guess: [5, 1, 2, 3], mark: mark(code, [5, 1, 2, 3]) },
      { guess: [0, 5, 2, 3], mark: mark(code, [0, 5, 2, 3]) },
    ];
    const many = Array.from({ length: 101 }, () => botThinkMs(decoderView(options, vague), rng, 'joueur').ms);
    const one = Array.from({ length: 101 }, () => botThinkMs(decoderView(options, sharp), rng, 'joueur').ms);
    expect(median(many)).toBeGreaterThan(20_000);
    expect(median(one)).toBeLessThan(12_000);
  });

  it('compose en quelques secondes et enchaîne en deux ou trois', () => {
    const rng = createSeededRng(11);
    const state = createGame({ options }, rng);
    const composing = viewFor(state, 0);
    const compose = botThinkMs(composing, rng, 'joueur').ms;
    expect(compose).toBeGreaterThanOrEqual(BOT_PACE.composeMinMs);
    expect(compose).toBeLessThanOrEqual(BOT_PACE.composeMaxMs);
    const ready = botThinkMs({ ...composing, canSubmitCode: false, canReady: true }, rng, 'joueur').ms;
    expect(ready).toBeGreaterThanOrEqual(BOT_PACE.readyMinMs);
    expect(ready).toBeLessThanOrEqual(BOT_PACE.readyMaxMs);
  });
});
