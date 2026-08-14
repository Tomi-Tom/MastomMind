/**
 * Test de sécurité. Il n'a qu'un objet : **prouver qu'aucune `GameView` ne
 * contient le code que ce siège doit deviner** tant que la manche n'est pas
 * finie (R98, R99).
 *
 * Trois angles d'attaque, parce qu'un seul ne suffirait pas :
 *
 *  1. **Balayage de la vue entière.** On parcourt récursivement la vue
 *     sérialisée et on cherche le code cherché, sous forme de n'importe quel
 *     tableau de nombres, à n'importe quelle profondeur. Un futur champ ajouté
 *     à `GameView` sera balayé sans qu'on ait à y penser.
 *  2. **Indiscernabilité.** Deux parties qui ne diffèrent que par le code
 *     cherché, et qui ont produit exactement les mêmes marques, doivent donner
 *     des vues **structurellement identiques**. C'est la formulation forte :
 *     même une information partielle sur le code ferait diverger les deux vues.
 *  3. **Partie complète, dans les deux modes.** Les deux premiers contrôles
 *     tournent à chaque état d'un match joué de bout en bout par le robot.
 *
 * Le balayage saute les champs `guess` : une proposition appartient à celui qui
 * l'a écrite, et il arrive qu'elle coïncide par hasard avec l'autre code. Ce
 * n'est pas une fuite — c'est le joueur qui a produit ce tableau. La règle est
 * vérifiée à part : une proposition n'égale le code cherché que si son auteur
 * vient précisément de le trouver.
 */

import { describe, expect, it } from 'vitest';

import { chooseAction, type BotMemory } from './bot.js';
import { applyAction, createGame, DEFAULT_OPTIONS, sanitizeOptions } from './game.js';
import { createSeededRng } from './rng.js';
import { ALL_SEATS, opponentOf, type GameState, type RoomOptions } from './types.js';
import { viewFor, type GameView } from './views.js';

/* ------------------------------------------------------------------ */
/* Outils de balayage                                                  */
/* ------------------------------------------------------------------ */

const isNumberArray = (value: unknown): value is number[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'number');

/**
 * Tous les tableaux de nombres atteignables dans une valeur, à toute
 * profondeur, en ignorant les clés listées.
 */
function numberArrays(value: unknown, skip: readonly string[]): number[][] {
  const found: number[][] = [];
  const walk = (node: unknown): void => {
    if (isNumberArray(node)) {
      found.push(node);
      return;
    }
    if (Array.isArray(node)) {
      for (const item of node) walk(item);
      return;
    }
    if (typeof node === 'object' && node !== null) {
      for (const [key, item] of Object.entries(node)) {
        if (skip.includes(key)) continue;
        walk(item);
      }
    }
  };
  walk(value);
  return found;
}

const same = (a: readonly number[], b: readonly number[]): boolean =>
  a.length === b.length && a.every((value, index) => value === b[index]);

/**
 * Contrôle central : la vue de `seat` ne doit contenir nulle part le code
 * composé par l'adversaire, tant qu'il n'est pas révélé.
 */
function assertNoLeak(state: GameState, seat: number): GameView {
  const view = viewFor(state, seat);
  const other = opponentOf(seat);
  const target = state.codes[other];
  const revealed = state.revealed[other] === true;

  // La ligne qui compte : le code cherché n'est jamais servi tel quel.
  if (!revealed) {
    expect(view.codes[other]).toBeNull();
  }

  if (target !== null && target !== undefined && !revealed) {
    const arrays = numberArrays(JSON.parse(JSON.stringify(view)), ['guess']);
    const leaked = arrays.filter((candidate) => same(candidate, target));
    if (leaked.length > 0) {
      throw new Error(
        `fuite du code cherché dans la vue du siège ${String(seat)} : ${JSON.stringify({
          target,
          view,
        })}`,
      );
    }
    // Une proposition n'égale le code cherché que si son auteur vient de le
    // trouver — auquel cas la manche est finie et le code révélé (R71, R101).
    for (const attempt of view.myAttempts) {
      expect(same(attempt.guess, target)).toBe(false);
    }
  }
  return view;
}

/* ------------------------------------------------------------------ */
/* Pilotage d'un match complet par le robot                            */
/* ------------------------------------------------------------------ */

function options(overrides: Partial<RoomOptions>): RoomOptions {
  return sanitizeOptions({ ...DEFAULT_OPTIONS, ...overrides });
}

/** Joue un match entier, en passant chaque état à l'inspecteur. */
function drive(
  setup: RoomOptions,
  seed: number,
  inspect: (state: GameState) => void,
): GameState {
  const rng = createSeededRng(seed);
  let state = createGame({ options: setup }, rng);
  const memories: (BotMemory | null)[] = [null, null];
  let guard = 0;

  while (state.phase !== 'match-over') {
    if ((guard += 1) > 20_000) throw new Error('match sans fin');
    inspect(state);
    // On alterne le siège servi en premier : sinon, en duel, le siège 0
    // gagnerait systématiquement la course et le siège 1 ne serait jamais
    // observé en vainqueur.
    const order = guard % 2 === 0 ? [0, 1] : [1, 0];
    let acted = false;
    for (const seat of order) {
      const view = viewFor(state, seat);
      const memory = memories[seat] ?? undefined;
      const step = chooseAction(view, rng, memory);
      if (step.action === null) continue;
      memories[seat] = step.memory;
      state = applyAction(state, step.action, rng, seat).state;
      acted = true;
      break;
    }
    if (!acted) throw new Error(`personne ne peut jouer en phase ${state.phase}`);
  }
  inspect(state);
  return state;
}

/* ------------------------------------------------------------------ */
/* 1 et 3 : balayage sur des matchs complets                           */
/* ------------------------------------------------------------------ */

describe('viewFor — le code cherché ne fuit jamais (R98, R99)', () => {
  for (const mode of ['simultane', 'alterne'] as const) {
    it(`mode ${mode} : aucune vue ne contient le code à deviner, sur un match complet`, () => {
      const setup = options({ mode, manches: 3, colonnes: 4, couleurs: 6, essais: 10 });
      let inspections = 0;
      const final = drive(setup, 1_312, (state) => {
        for (const seat of ALL_SEATS) {
          assertNoLeak(state, seat);
          inspections += 1;
        }
      });
      expect(final.phase).toBe('match-over');
      expect(final.winner).not.toBeNull();
      // Le contrôle a bien tourné : un match de 3 manches produit des dizaines
      // d'états, pas deux.
      expect(inspections).toBeGreaterThan(40);
    });

    it(`mode ${mode} : idem sans doublon et sur six colonnes`, () => {
      const setup = options({
        mode,
        manches: 3,
        colonnes: 6,
        couleurs: 4,
        essais: 12,
        doublons: false,
      });
      // R19 : les couleurs ont été relevées, sinon aucun code n'existerait.
      expect(setup.couleurs).toBe(6);
      const final = drive(setup, 90_210, (state) => {
        for (const seat of ALL_SEATS) assertNoLeak(state, seat);
      });
      expect(final.phase).toBe('match-over');
    });
  }
});

/* ------------------------------------------------------------------ */
/* 2 : indiscernabilité                                                */
/* ------------------------------------------------------------------ */

describe('viewFor — indiscernabilité (R99)', () => {
  const DUEL = options({ mode: 'simultane', manches: 3, colonnes: 4, couleurs: 6, essais: 10 });

  /** Deux mondes identiques sauf le code du siège 1, avec les mêmes marques. */
  function twoWorlds(secret: number[]): GameState {
    const rng = createSeededRng(1);
    let state = createGame({ options: DUEL }, rng);
    const moves: [number, { type: 'submit-code'; code: number[] } | { type: 'guess'; guess: number[] }][] = [
      [0, { type: 'submit-code', code: [0, 1, 2, 3] }],
      [1, { type: 'submit-code', code: secret }],
      [0, { type: 'guess', guess: [1, 1, 1, 1] }],
      [1, { type: 'guess', guess: [0, 0, 0, 0] }],
      [0, { type: 'guess', guess: [1, 1, 1, 1] }],
    ];
    for (const [seat, action] of moves) {
      state = applyAction(state, action, rng, seat).state;
    }
    return state;
  }

  it('deux codes cherchés différents produisant les mêmes marques donnent la même vue', () => {
    // [4,4,5,5] et [5,5,4,4] rendent tous deux { exact: 0, colour: 0 } contre
    // [1,1,1,1] : rien ne distingue les deux mondes pour le siège 0.
    const first = twoWorlds([4, 4, 5, 5]);
    const second = twoWorlds([5, 5, 4, 4]);
    expect(first.codes[1]).not.toEqual(second.codes[1]);
    expect(viewFor(first, 0)).toEqual(viewFor(second, 0));
    // Le siège 1, lui, voit son propre code : les deux vues diffèrent (R104).
    expect(viewFor(first, 1)).not.toEqual(viewFor(second, 1));
  });

  it('la vue du décodeur est indépendante du code avant toute proposition', () => {
    const rng = createSeededRng(2);
    const build = (secret: number[]): GameState => {
      let state = createGame({ options: DUEL }, rng);
      state = applyAction(state, { type: 'submit-code', code: [0, 1, 2, 3] }, rng, 0).state;
      return applyAction(state, { type: 'submit-code', code: secret }, rng, 1).state;
    };
    expect(viewFor(build([5, 5, 5, 5]), 0)).toEqual(viewFor(build([0, 1, 2, 4]), 0));
  });
});

/* ------------------------------------------------------------------ */
/* Ce que la vue doit montrer                                          */
/* ------------------------------------------------------------------ */

describe('viewFor — ce qui est visible', () => {
  const DUEL = options({ mode: 'simultane', manches: 3, colonnes: 3, couleurs: 4, essais: 8 });
  const TURNS = options({ mode: 'alterne', manches: 3, colonnes: 3, couleurs: 4, essais: 8 });

  function duel(): GameState {
    const rng = createSeededRng(3);
    let state = createGame({ options: DUEL }, rng);
    state = applyAction(state, { type: 'submit-code', code: [0, 1, 2] }, rng, 0).state;
    return applyAction(state, { type: 'submit-code', code: [3, 3, 3] }, rng, 1).state;
  }

  it('R104 : chacun voit son propre code dès qu’il l’a soumis', () => {
    const rng = createSeededRng(4);
    const state = applyAction(
      createGame({ options: DUEL }, rng),
      { type: 'submit-code', code: [0, 1, 2] },
      rng,
      0,
    ).state;
    expect(viewFor(state, 0).codes[0]).toEqual([0, 1, 2]);
    // L'autre sait qu'un code est posé, sans en connaître le contenu (R124).
    const opponent = viewFor(state, 1);
    expect(opponent.codes[0]).toBeNull();
    expect(opponent.submitted).toEqual([true, false]);
  });

  it('R105, D14 : chacun voit toutes les propositions faites sur son propre code', () => {
    const rng = createSeededRng(5);
    const state = applyAction(duel(), { type: 'guess', guess: [0, 0, 1] }, rng, 1).state;
    const coder = viewFor(state, 0);
    expect(coder.attemptsOnMyCode).toEqual([
      { guess: [0, 0, 1], mark: { exact: 1, colour: 1 } },
    ]);
    expect(coder.myAttempts).toEqual([]);
  });

  it('R106 : chacun voit le décompte des propositions adverses, jamais le code', () => {
    const rng = createSeededRng(6);
    const state = applyAction(duel(), { type: 'guess', guess: [0, 0, 1] }, rng, 1).state;
    const decoder = viewFor(state, 1);
    expect(decoder.attemptsUsed).toEqual([0, 1]);
    expect(decoder.attemptsRemaining).toEqual([8, 7]);
    expect(decoder.codes[0]).toBeNull();
  });

  it('R101, R130 : tous les codes sont révélés à la fin de la manche', () => {
    const rng = createSeededRng(7);
    const state = applyAction(duel(), { type: 'guess', guess: [0, 1, 2] }, rng, 1).state;
    expect(state.phase).toBe('round-over');
    for (const seat of ALL_SEATS) {
      expect(viewFor(state, seat).codes).toEqual([
        [0, 1, 2],
        [3, 3, 3],
      ]);
    }
  });

  it('R82, R103 : en alterné, le code du temps 1 est révélé dès la fin du temps 1', () => {
    const rng = createSeededRng(8);
    let state = createGame({ options: TURNS }, rng);
    const coder = state.firstCoder;
    const decoder = opponentOf(coder);
    state = applyAction(state, { type: 'submit-code', code: [0, 1, 2] }, rng, coder).state;
    state = applyAction(state, { type: 'guess', guess: [0, 1, 2] }, rng, decoder).state;
    expect(state.leg).toBe(1);
    // Le décodeur du temps 1 voit enfin ce qu'il cherchait.
    expect(viewFor(state, decoder).codes[coder]).toEqual([0, 1, 2]);
    // Le code du temps 2 n'existe pas encore ; rien ne le laisse deviner.
    expect(viewFor(state, coder).codes[decoder]).toBeNull();
    // Et le nombre d'essais du temps 1 est public : c'est l'objectif à battre.
    expect(viewFor(state, coder).crackedIn).toEqual(
      coder === 0 ? [null, 1] : [1, null],
    );
  });

  it('R99 : viewFor refuse un siège inexistant', () => {
    expect(() => viewFor(duel(), 2)).toThrow(RangeError);
    expect(() => viewFor(duel(), -1)).toThrow(RangeError);
  });

  it('la vue ne partage aucune référence avec l’état', () => {
    const state = duel();
    const view = viewFor(state, 0);
    const own = view.codes[0];
    expect(own).toEqual([0, 1, 2]);
    if (own) own[0] = 9;
    expect(state.codes[0]).toEqual([0, 1, 2]);
    view.scores[0] = 99;
    expect(state.scores).toEqual([0, 0]);
  });
});
