/**
 * Machine à états : options, deux modes, décompte des manches, fin de match,
 * manches nulles, égalités, actions illégales.
 *
 * Chaque test cite la ou les règles qu'il vérifie.
 */

import { describe, expect, it } from 'vitest';

import {
  applyAction,
  claimableBy,
  claimRound,
  createGame,
  DEFAULT_OPTIONS,
  forfeit,
  roundStartedEvent,
  sanitizeOptions,
  winThreshold,
} from './game.js';
import { createSeededRng } from './rng.js';
import { attemptLimit, attemptsLeft, codersFor, decodersFor, isDone, randomCode } from './rules.js';
import {
  IllegalActionError,
  type Action,
  type GameEvent,
  type GameState,
  type GameStep,
  type Rng,
  type RoomOptions,
} from './types.js';

/** Tirage nul : le codeur du temps 1 de la première manche est le siège 0. */
const ZERO_RNG: Rng = { nextInt: () => 0 };
/** Tirage maximal : le codeur du temps 1 est le siège 1. */
const ONE_RNG: Rng = { nextInt: (max: number) => max - 1 };

function start(options: Partial<RoomOptions>, rng: Rng = ZERO_RNG): GameState {
  return createGame({ options: { ...DEFAULT_OPTIONS, ...options } }, rng);
}

function act(state: GameState, actor: number, action: Action): GameStep {
  return applyAction(state, action, ZERO_RNG, actor);
}

/** Enchaîne une suite d'actions et concatène les événements produits. */
function run(state: GameState, moves: readonly (readonly [number, Action])[]): GameStep {
  let current = state;
  const events: GameEvent[] = [];
  for (const [actor, action] of moves) {
    const step = act(current, actor, action);
    current = step.state;
    events.push(...step.events);
  }
  return { state: current, events };
}

const code = (...values: number[]): Action => ({ type: 'submit-code', code: values });
const guess = (...values: number[]): Action => ({ type: 'guess', guess: values });
const READY: Action = { type: 'ready' };

/**
 * Répète la même action `count` fois pour un siège.
 *
 * Rien n'interdit de rejouer une proposition déjà faite : c'est un mauvais coup,
 * pas un coup illégal. C'est le moyen le plus court d'épuiser un décodeur.
 */
function repeat(actor: number, action: Action, count: number): (readonly [number, Action])[] {
  return Array.from({ length: count }, () => [actor, action] as const);
}

function types(events: readonly GameEvent[]): string[] {
  return events.map((event) => event.type);
}

/* ------------------------------------------------------------------ */
/* Options                                                             */
/* ------------------------------------------------------------------ */

describe('sanitizeOptions', () => {
  it('R15, R16 : une entrée vide rend les défauts', () => {
    expect(sanitizeOptions(undefined)).toEqual(DEFAULT_OPTIONS);
    expect(sanitizeOptions(null)).toEqual(DEFAULT_OPTIONS);
    expect(sanitizeOptions('nawak')).toEqual(DEFAULT_OPTIONS);
    expect(sanitizeOptions(42)).toEqual(DEFAULT_OPTIONS);
  });

  it('R16 : toute valeur hors domaine ou du mauvais type retombe sur le défaut', () => {
    expect(
      sanitizeOptions({
        mode: 'coop',
        manches: 4,
        colonnes: 9,
        couleurs: '6',
        essais: 11,
        doublons: 'oui',
      }),
    ).toEqual(DEFAULT_OPTIONS);
  });

  it('R17 : une valeur paire de manches est hors domaine', () => {
    expect(sanitizeOptions({ manches: 2 }).manches).toBe(3);
    expect(sanitizeOptions({ manches: 7 }).manches).toBe(7);
  });

  it('R16 : les valeurs valides passent telles quelles', () => {
    expect(
      sanitizeOptions({
        mode: 'alterne',
        manches: 5,
        colonnes: 6,
        couleurs: 8,
        essais: 15,
        doublons: false,
      }),
    ).toEqual({
      mode: 'alterne',
      manches: 5,
      colonnes: 6,
      couleurs: 8,
      essais: 15,
      doublons: false,
    });
  });

  it('R18, R19 : sans doublon, les couleurs sont relevées au niveau des colonnes', () => {
    expect(sanitizeOptions({ doublons: false, colonnes: 6, couleurs: 4 }).couleurs).toBe(6);
    expect(sanitizeOptions({ doublons: false, colonnes: 5, couleurs: 4 }).couleurs).toBe(5);
    // Colonnes 3 : le plus petit domaine de couleurs (4) suffit déjà.
    expect(sanitizeOptions({ doublons: false, colonnes: 3, couleurs: 4 }).couleurs).toBe(4);
    // Avec doublons, aucune contrainte : 4 couleurs pour 6 colonnes est légal.
    expect(sanitizeOptions({ doublons: true, colonnes: 6, couleurs: 4 }).couleurs).toBe(4);
  });

  it('R19 : la correction laisse toujours au moins un code possible', () => {
    for (const colonnes of [3, 4, 5, 6]) {
      for (const couleurs of [4, 5, 6, 7, 8]) {
        const options = sanitizeOptions({ doublons: false, colonnes, couleurs });
        expect(options.couleurs).toBeGreaterThanOrEqual(options.colonnes);
      }
    }
  });

  it('R21 : sanitizeOptions est idempotente', () => {
    const inputs: unknown[] = [
      {},
      { doublons: false, colonnes: 6, couleurs: 4 },
      { mode: 'alterne', manches: 7, essais: 8 },
      { colonnes: 99 },
    ];
    for (const input of inputs) {
      const once = sanitizeOptions(input);
      expect(sanitizeOptions(once)).toEqual(once);
    }
  });

  it('R91 : le seuil de victoire vaut ⌈N/2⌉', () => {
    expect([1, 3, 5, 7].map(winThreshold)).toEqual([1, 2, 3, 4]);
  });
});

/* ------------------------------------------------------------------ */
/* Création                                                            */
/* ------------------------------------------------------------------ */

describe('createGame', () => {
  it('R53, R93 : la partie s’ouvre en composition, score à zéro, manche 1', () => {
    const state = start({});
    expect(state.phase).toBe('composing');
    expect(state.round).toBe(1);
    expect(state.scores).toEqual([0, 0]);
    expect(state.codes).toEqual([null, null]);
    expect(state.winner).toBeNull();
  });

  it('R20 : les options passent par sanitizeOptions même si elles sont absurdes', () => {
    const state = createGame({ options: { colonnes: 42, doublons: false, couleurs: 4 } }, ZERO_RNG);
    expect(state.options).toEqual(sanitizeOptions({ colonnes: 42, doublons: false, couleurs: 4 }));
  });

  it('R65, R125 : en simultané, les deux sièges composent', () => {
    const state = start({ mode: 'simultane' });
    expect([...codersFor(state)]).toEqual([0, 1]);
    expect(roundStartedEvent(state)).toEqual({ type: 'round-started', round: 1, codersSeat: [0, 1] });
  });

  it('R78, R79 : en alterné, un seul siège compose, et le rng le désigne', () => {
    expect([...codersFor(start({ mode: 'alterne' }, ZERO_RNG))]).toEqual([0]);
    expect([...codersFor(start({ mode: 'alterne' }, ONE_RNG))]).toEqual([1]);
  });

  it('R144 : à graine égale, deux créations donnent le même état', () => {
    const a = createGame({ options: { mode: 'alterne' } }, createSeededRng(7));
    const b = createGame({ options: { mode: 'alterne' } }, createSeededRng(7));
    expect(a).toEqual(b);
  });
});

/* ------------------------------------------------------------------ */
/* Mode simultané                                                      */
/* ------------------------------------------------------------------ */

/** Le plus petit duel du domaine : 3 colonnes, 4 couleurs, 8 essais (R15). */
const DUEL: Partial<RoomOptions> = {
  mode: 'simultane',
  manches: 1,
  colonnes: 3,
  couleurs: 4,
  essais: 8,
  doublons: true,
};
/** Une proposition fausse pour les deux codes de `duelReady`. */
const MISS = guess(1, 0, 0);

/** Les deux codes posés, la manche est en phase de recherche. */
function duelReady(options: Partial<RoomOptions> = DUEL): GameState {
  return run(start(options), [
    [0, code(0, 1, 2)],
    [1, code(3, 3, 3)],
  ]).state;
}

describe('mode simultané', () => {
  it('R66, R67 : la phase ne bascule qu’une fois les deux codes soumis', () => {
    const first = act(start(DUEL), 0, code(0, 1, 2));
    expect(first.state.phase).toBe('composing');
    expect(types(first.events)).toEqual(['code-submitted']);
    const second = act(first.state, 1, code(3, 3, 3));
    expect(second.state.phase).toBe('guessing');
  });

  it('R124 : code-submitted ne porte que le siège, jamais le code', () => {
    const step = act(start(DUEL), 0, code(0, 1, 2));
    expect(step.events[0]).toEqual({ type: 'code-submitted', seat: 0 });
  });

  it('R68, R69 : chacun propose sans attendre l’autre, et peut le distancer', () => {
    const state = run(duelReady(), [
      [0, guess(0, 0, 0)],
      [0, guess(1, 1, 1)],
    ]).state;
    expect(state.attempts[0]).toHaveLength(2);
    expect(state.attempts[1]).toHaveLength(0);
    expect(state.phase).toBe('guessing');
  });

  it('R55, R126, R128 : chaque proposition est marquée immédiatement et indexée', () => {
    // Le siège 1 cherche le code du siège 0, soit [0,1,2].
    const step = act(duelReady(), 1, guess(0, 2, 1));
    expect(step.events).toEqual([
      { type: 'guess-made', seat: 1, guess: [0, 2, 1], mark: { exact: 1, colour: 2 }, index: 0 },
    ]);
  });

  it('R70, R71, R129, R131 : le premier qui trouve gagne, et le match suit dans le même lot', () => {
    const step = act(duelReady(), 1, guess(0, 1, 2));
    expect(types(step.events)).toEqual([
      'guess-made',
      'code-cracked',
      'round-over',
      'match-over',
    ]);
    const cracked = step.events[1];
    expect(cracked).toEqual({ type: 'code-cracked', seat: 1, attempts: 1 });
    const over = step.events[2];
    expect(over).toEqual({
      type: 'round-over',
      round: 1,
      winner: 1,
      codes: [
        [0, 1, 2],
        [3, 3, 3],
      ],
    });
    expect(step.state.scores).toEqual([0, 1]);
    expect(step.state.phase).toBe('match-over');
    expect(step.state.winner).toBe(1);
  });

  it('R72, R117 : la proposition arrivée après la découverte adverse est refusée', () => {
    const state = run(duelReady({ ...DUEL, manches: 3 }), [[1, guess(0, 1, 2)]]).state;
    expect(state.phase).toBe('round-over');
    expect(() => act(state, 0, guess(3, 3, 3))).toThrowError(
      expect.objectContaining({ code: 'WRONG_PHASE' }),
    );
  });

  it('R73 : un décodeur épuisé n’arrête pas la manche, l’autre joue seul', () => {
    // Le siège 0 cherche [3,3,3] : huit propositions fausses l'épuisent.
    const step = run(duelReady({ ...DUEL, manches: 3 }), repeat(0, MISS, 8));
    expect(types(step.events).filter((type) => type === 'attempts-exhausted')).toHaveLength(1);
    expect(step.state.phase).toBe('guessing');
    expect(() => act(step.state, 0, guess(3, 3, 3))).toThrowError(
      expect.objectContaining({ code: 'NO_ATTEMPTS_LEFT' }),
    );
    // L'adversaire continue et l'emporte.
    const won = act(step.state, 1, guess(0, 1, 2));
    expect(won.state.roundWinner).toBe(1);
  });

  it('R74 : les deux épuisés sans trouver, la manche est nulle', () => {
    const step = run(duelReady({ ...DUEL, manches: 3 }), [
      ...repeat(0, MISS, 8),
      ...repeat(1, MISS, 8),
    ]);
    expect(step.state.phase).toBe('round-over');
    expect(step.state.roundWinner).toBeNull();
    expect(step.state.scores).toEqual([0, 0]);
    const over = step.events[step.events.length - 1];
    expect(over).toEqual({
      type: 'round-over',
      round: 1,
      winner: null,
      codes: [
        [0, 1, 2],
        [3, 3, 3],
      ],
    });
  });

  it('R75, R146 : à découverte simultanée, l’ordre d’application tranche', () => {
    // Les deux trouvent à leur première proposition : celui que le serveur
    // applique en premier emporte la manche. Le moteur n'a pas d'horloge.
    const first = act(duelReady({ ...DUEL, manches: 3 }), 0, guess(3, 3, 3));
    expect(first.state.roundWinner).toBe(0);
    const other = act(duelReady({ ...DUEL, manches: 3 }), 1, guess(0, 1, 2));
    expect(other.state.roundWinner).toBe(1);
  });
});

/* ------------------------------------------------------------------ */
/* Mode alterné                                                        */
/* ------------------------------------------------------------------ */

const TURNS: Partial<RoomOptions> = {
  mode: 'alterne',
  manches: 1,
  colonnes: 3,
  couleurs: 4,
  essais: 8,
  doublons: true,
};

/** Manche alternée où personne ne trouve : les deux temps s'épuisent (R89). */
const drawnRound: (readonly [number, Action])[] = [
  [0, code(0, 1, 2)],
  ...repeat(1, MISS, 8),
  [1, code(3, 3, 3)],
  ...repeat(0, MISS, 8),
];

describe('mode alterné', () => {
  it('R78, R116 : seul le codeur du temps courant peut composer', () => {
    const state = start(TURNS);
    expect(() => act(state, 1, code(0, 1, 2))).toThrowError(
      expect.objectContaining({ code: 'NOT_YOUR_TURN' }),
    );
    expect(act(state, 0, code(0, 1, 2)).state.phase).toBe('guessing');
  });

  it('R77, R81 : le décodeur du temps 1 est l’adversaire du codeur', () => {
    const state = act(start(TURNS), 0, code(0, 1, 2)).state;
    expect([...decodersFor(state)]).toEqual([1]);
    expect(() => act(state, 0, guess(0, 0, 0))).toThrowError(
      expect.objectContaining({ code: 'NOT_YOUR_TURN' }),
    );
  });

  it('R82, R83, R103 : fin du temps 1, code révélé et retour en composition', () => {
    const step = run(start(TURNS), [
      [0, code(0, 1, 2)],
      [1, guess(0, 1, 2)],
    ]);
    expect(types(step.events)).toEqual(['code-submitted', 'guess-made', 'code-cracked', 'round-started']);
    expect(step.state.phase).toBe('composing');
    expect(step.state.leg).toBe(1);
    // Le code du temps 1 est public, celui du temps 2 n'existe pas encore.
    expect(step.state.revealed).toEqual([true, false]);
    expect([...codersFor(step.state)]).toEqual([1]);
  });

  it('R84, D11 : le temps 2 s’arrête dès qu’il ne peut plus égaliser', () => {
    const opened = run(start(TURNS), [
      [0, code(0, 1, 2)],
      // Le siège 1 trouve en deux essais.
      [1, guess(0, 0, 0)],
      [1, guess(0, 1, 2)],
      [1, code(3, 3, 3)],
    ]).state;
    // Le décodeur du temps 2 (siège 0) n'a droit qu'à deux propositions.
    expect(attemptLimit(opened, 0)).toBe(2);
    const step = run(opened, [
      [0, guess(0, 0, 0)],
      [0, guess(1, 1, 1)],
    ]);
    expect(types(step.events).slice(-3)).toEqual([
      'attempts-exhausted',
      'round-over',
      'match-over',
    ]);
    // R86, R87 : trouver bat ne pas trouver.
    expect(step.state.roundWinner).toBe(1);
    expect(step.state.scores).toEqual([0, 1]);
  });

  it('R85 : si le temps 1 n’a pas trouvé, le temps 2 garde ses essais complets', () => {
    const opened = run(start(TURNS), [
      [0, code(0, 1, 2)],
      ...repeat(1, MISS, 8),
      [1, code(3, 3, 3)],
    ]).state;
    expect(attemptLimit(opened, 0)).toBe(8);
    // R87 : le siège 0 trouve, le siège 1 n'a pas trouvé : le siège 0 gagne.
    const step = act(opened, 0, guess(3, 3, 3));
    expect(step.state.roundWinner).toBe(0);
  });

  it('R86 : le vainqueur est celui qui a trouvé en moins d’essais', () => {
    const step = run(start(TURNS), [
      [0, code(0, 1, 2)],
      [1, guess(0, 0, 0)],
      [1, guess(1, 1, 1)],
      [1, guess(0, 1, 2)], // trouvé en 3
      [1, code(3, 3, 3)],
      [0, guess(3, 3, 3)], // trouvé en 1
    ]);
    expect(step.state.roundWinner).toBe(0);
  });

  it('R88 : égalité stricte, la manche est nulle et ne compte pour personne', () => {
    const step = run(start({ ...TURNS, manches: 3 }), [
      [0, code(0, 1, 2)],
      [1, guess(0, 0, 0)],
      [1, guess(0, 1, 2)], // trouvé en 2
      [1, code(3, 3, 3)],
      [0, guess(0, 0, 0)],
      [0, guess(3, 3, 3)], // trouvé en 2 aussi
    ]);
    expect(step.state.roundWinner).toBeNull();
    expect(step.state.scores).toEqual([0, 0]);
  });

  it('R89 : aucun des deux n’a trouvé, la manche est nulle', () => {
    const step = run(start({ ...TURNS, manches: 3 }), drawnRound);
    expect(step.state.roundWinner).toBeNull();
    expect(step.state.phase).toBe('round-over');
  });

  it('R79, R80 : le codeur initial alterne d’une manche à l’autre', () => {
    const nul = run(start({ ...TURNS, manches: 3 }), drawnRound).state;
    expect(nul.firstCoder).toBe(0);
    const next = run(nul, [
      [0, READY],
      [1, READY],
    ]).state;
    expect(next.firstCoder).toBe(1);
    expect([...codersFor(next)]).toEqual([1]);
  });
});

/* ------------------------------------------------------------------ */
/* Match : décompte des manches et fin                                 */
/* ------------------------------------------------------------------ */

describe('le match', () => {
  const BO3: Partial<RoomOptions> = { ...DUEL, manches: 3 };

  /** Une manche gagnée par `winner` en simultané, jusqu'à `round-over`. */
  function winRound(state: GameState, winner: number): GameStep {
    const own = winner === 0 ? code(0, 1, 2) : code(3, 3, 3);
    const other = winner === 0 ? code(3, 3, 3) : code(0, 1, 2);
    const target = winner === 0 ? guess(3, 3, 3) : guess(0, 1, 2);
    return run(state, [
      [winner, own],
      [1 - winner, other],
      [winner, target],
    ]);
  }

  it('R97, R118 : la manche suivante attend le ready des deux joueurs', () => {
    const over = winRound(start(BO3), 0).state;
    expect(over.phase).toBe('round-over');
    const one = act(over, 0, READY);
    expect(one.events).toEqual([]);
    expect(one.state.phase).toBe('round-over');
    // R118 : le second ready du même siège est idempotent et ne lève pas.
    const again = act(one.state, 0, READY);
    expect(again.events).toEqual([]);
    expect(again.state).toEqual(one.state);
    const both = act(one.state, 1, READY);
    expect(types(both.events)).toEqual(['round-started']);
    expect(both.state.phase).toBe('composing');
    expect(both.state.round).toBe(2);
  });

  it('R91, R92, R95 : le match s’arrête à l’atteinte du seuil', () => {
    let state = winRound(start(BO3), 0).state;
    state = run(state, [
      [0, READY],
      [1, READY],
    ]).state;
    const step = winRound(state, 0);
    expect(types(step.events).slice(-1)).toEqual(['match-over']);
    const over = step.events[step.events.length - 1];
    expect(over).toEqual({ type: 'match-over', winner: 0, scores: [2, 0] });
    expect(step.state.phase).toBe('match-over');
    expect(step.state.round).toBe(2);
  });

  it('R94, D9 : une manche nulle ne consomme pas de manche, on rejoue la même', () => {
    const nul = run(duelReady(BO3), [...repeat(0, MISS, 8), ...repeat(1, MISS, 8)]).state;
    expect(nul.roundWinner).toBeNull();
    expect(nul.round).toBe(1);
    const next = run(nul, [
      [0, READY],
      [1, READY],
    ]).state;
    expect(next.round).toBe(1);
    expect(next.scores).toEqual([0, 0]);
  });

  it('R59, R119 : rien ne part de match-over, ready compris', () => {
    const over = winRound(start({ ...DUEL, manches: 1 }), 1).state;
    expect(over.phase).toBe('match-over');
    for (const action of [READY, guess(0, 0, 0), code(0, 1, 2)]) {
      expect(() => act(over, 0, action)).toThrowError(
        expect.objectContaining({ code: 'WRONG_PHASE' }),
      );
    }
  });

  it('R90, R91 : un « meilleur des 7 » demande quatre manches', () => {
    let state = start({ ...DUEL, manches: 7 });
    for (let round = 0; round < 4; round += 1) {
      state = winRound(state, 1).state;
      if (state.phase === 'round-over') {
        state = run(state, [
          [0, READY],
          [1, READY],
        ]).state;
      }
    }
    expect(state.phase).toBe('match-over');
    expect(state.scores).toEqual([0, 4]);
  });
});

/* ------------------------------------------------------------------ */
/* Actions illégales                                                   */
/* ------------------------------------------------------------------ */

describe('actions illégales (R107 à R122)', () => {
  it('R110 : mauvaise longueur', () => {
    expect(() => act(start(DUEL), 0, code(0, 1))).toThrowError(
      expect.objectContaining({ code: 'BAD_LENGTH' }),
    );
    expect(() => act(duelReady(), 0, guess(0, 1, 2, 3))).toThrowError(
      expect.objectContaining({ code: 'BAD_LENGTH' }),
    );
  });

  it('R111 : couleur hors domaine, non entière ou non numérique', () => {
    const state = start(DUEL);
    const bad: unknown[] = [4, -1, 1.5, Number.NaN, null, undefined, '2'];
    for (const value of bad) {
      const action = { type: 'submit-code', code: [0, 1, value] } as unknown as Action;
      expect(() => act(state, 0, action)).toThrowError(
        expect.objectContaining({ code: 'BAD_COLOUR' }),
      );
    }
  });

  it('R110 : une entrée qui n’est même pas un tableau', () => {
    const action = { type: 'submit-code', code: 'rouge' } as unknown as Action;
    expect(() => act(start(DUEL), 0, action)).toThrowError(
      expect.objectContaining({ code: 'BAD_LENGTH' }),
    );
  });

  it('R112, R24 : doublon interdit quand l’option est désactivée', () => {
    const state = start({ ...DUEL, doublons: false, couleurs: 4 });
    expect(() => act(state, 0, code(1, 1, 2))).toThrowError(
      expect.objectContaining({ code: 'DUPLICATE_FORBIDDEN' }),
    );
    expect(act(state, 0, code(1, 0, 2)).state.codes[0]).toEqual([1, 0, 2]);
  });

  it('R113 : action hors phase', () => {
    expect(() => act(start(DUEL), 0, guess(0, 1, 2))).toThrowError(
      expect.objectContaining({ code: 'WRONG_PHASE' }),
    );
    expect(() => act(duelReady(), 0, code(0, 1, 2))).toThrowError(
      expect.objectContaining({ code: 'WRONG_PHASE' }),
    );
    expect(() => act(start(DUEL), 0, READY)).toThrowError(
      expect.objectContaining({ code: 'WRONG_PHASE' }),
    );
  });

  it('R114, D7 : le code soumis est figé', () => {
    const state = act(start(DUEL), 0, code(0, 1, 2)).state;
    expect(() => act(state, 0, code(3, 3, 3))).toThrowError(
      expect.objectContaining({ code: 'ALREADY_SUBMITTED' }),
    );
  });

  it('R115 : plus de proposition après épuisement', () => {
    const spent = run(duelReady({ ...DUEL, manches: 3 }), repeat(0, MISS, 8)).state;
    expect(() => act(spent, 0, guess(3, 3, 3))).toThrowError(
      expect.objectContaining({ code: 'NO_ATTEMPTS_LEFT' }),
    );
  });

  it('R115 : un décodeur qui a trouvé n’a plus rien à jouer', () => {
    // Une découverte clôt toujours le temps courant : le décodeur se heurte
    // d'abord à la phase (R71, R83). Le décompte, lui, est déjà à zéro.
    const cracked = run(start({ ...TURNS, manches: 3 }), [
      [0, code(0, 1, 2)],
      [1, guess(0, 1, 2)],
    ]).state;
    expect(isDone(cracked, 1)).toBe(true);
    expect(attemptsLeft(cracked, 1)).toBe(0);
    expect(cracked.phase).toBe('composing');
    expect(() => act(cracked, 1, guess(0, 1, 2))).toThrowError(
      expect.objectContaining({ code: 'WRONG_PHASE' }),
    );
  });

  it('R109 : une action non attribuée à un siège est refusée', () => {
    const state = start(DUEL);
    expect(() => applyAction(state, code(0, 1, 2), ZERO_RNG)).toThrowError(
      expect.objectContaining({ code: 'BAD_SEAT' }),
    );
    expect(() => applyAction(state, code(0, 1, 2), ZERO_RNG, 2)).toThrowError(
      expect.objectContaining({ code: 'BAD_SEAT' }),
    );
  });

  it('R108, R121 : une action illégale ne change rien et ne coûte rien', () => {
    const state = duelReady({ ...DUEL, manches: 3 });
    const frozen = JSON.stringify(state);
    for (const action of [guess(9, 9, 9), guess(0, 1), code(0, 1, 2), READY]) {
      expect(() => act(state, 0, action)).toThrow(IllegalActionError);
    }
    expect(JSON.stringify(state)).toBe(frozen);
    expect(state.attempts[0]).toHaveLength(0);
    expect(state.scores).toEqual([0, 0]);
  });

  it('R120 : l’erreur porte un code machine stable', () => {
    try {
      act(start(DUEL), 0, code(0, 1, 9));
      expect.unreachable('une couleur hors domaine devait lever');
    } catch (error) {
      expect(error).toBeInstanceOf(IllegalActionError);
      if (error instanceof IllegalActionError) {
        expect(error.code).toBe('BAD_COLOUR');
        expect(error.name).toBe('IllegalActionError');
      }
    }
  });
});

/* ------------------------------------------------------------------ */
/* Immuabilité, déterminisme, forfait                                  */
/* ------------------------------------------------------------------ */

describe('immuabilité et déterminisme', () => {
  it('R61 : applyAction ne modifie jamais l’état reçu', () => {
    const state = duelReady({ ...DUEL, manches: 3 });
    const frozen = JSON.stringify(state);
    act(state, 0, guess(3, 3, 3));
    expect(JSON.stringify(state)).toBe(frozen);
  });

  it('R61 : l’état d’entrée reste jouable après l’appel', () => {
    const state = duelReady({ ...DUEL, manches: 3 });
    const a = act(state, 0, guess(0, 0, 0));
    const b = act(state, 0, guess(0, 0, 0));
    expect(a.state).toEqual(b.state);
    expect(a.events).toEqual(b.events);
  });

  it('R147 : l’état sérialisé puis relu se comporte à l’identique', () => {
    const state = duelReady({ ...DUEL, manches: 3 });
    const revived = JSON.parse(JSON.stringify(state)) as GameState;
    expect(act(revived, 0, guess(3, 3, 3)).state).toEqual(act(state, 0, guess(3, 3, 3)).state);
  });

  it('R144 : à graine égale et actions égales, tout est identique', () => {
    const scenario = (seed: number): GameStep => {
      const state = createGame({ options: { ...TURNS, manches: 3 } }, createSeededRng(seed));
      const coder = state.firstCoder;
      return run(state, [
        [coder, code(0, 1, 2)],
        [1 - coder, guess(0, 1, 2)],
      ]);
    };
    expect(scenario(99)).toEqual(scenario(99));
  });

  it('R145 : randomCode respecte les options, doublons compris', () => {
    const rng = createSeededRng(5);
    const options = sanitizeOptions({ doublons: false, colonnes: 5, couleurs: 5 });
    for (let draw = 0; draw < 200; draw += 1) {
      const drawn = randomCode(options, rng);
      expect(drawn).toHaveLength(5);
      expect(new Set(drawn).size).toBe(5);
      expect(drawn.every((colour) => colour >= 0 && colour < 5)).toBe(true);
    }
  });
});

describe('forfait (R138, R140, R141)', () => {
  it('R138, D10 : le match est perdu par l’absent, le score ne bouge pas', () => {
    const state = duelReady({ ...DUEL, manches: 3 });
    const step = forfeit(state, [1]);
    expect(types(step.events)).toEqual(['round-over', 'match-over']);
    expect(step.state.phase).toBe('match-over');
    expect(step.state.winner).toBe(0);
    expect(step.state.scores).toEqual([0, 0]);
  });

  it('R142 : les codes de la manche annulée sont révélés', () => {
    const step = forfeit(duelReady({ ...DUEL, manches: 3 }), [1]);
    const over = step.events[0];
    expect(over).toEqual({
      type: 'round-over',
      round: 1,
      winner: null,
      codes: [
        [0, 1, 2],
        [3, 3, 3],
      ],
    });
    expect(step.state.revealed).toEqual([true, true]);
  });

  it('R141, R96 : les deux absents, le match s’arrête sans vainqueur', () => {
    const step = forfeit(duelReady({ ...DUEL, manches: 3 }), [0, 1]);
    expect(step.state.winner).toBeNull();
    expect(step.events[step.events.length - 1]).toEqual({
      type: 'match-over',
      winner: null,
      scores: [0, 0],
    });
  });

  it('R137 : un forfait pendant la composition n’invente pas de code', () => {
    const step = forfeit(act(start(DUEL), 0, code(0, 1, 2)).state, [1]);
    const over = step.events[0];
    expect(over).toEqual({
      type: 'round-over',
      round: 1,
      winner: null,
      codes: [[0, 1, 2], []],
    });
  });

  it('R59 : on ne déclare pas forfait sur un match terminé', () => {
    const over = run(duelReady(), [[1, guess(0, 1, 2)]]).state;
    expect(() => forfeit(over, [0])).toThrowError(
      expect.objectContaining({ code: 'WRONG_PHASE' }),
    );
  });
});

/* ------------------------------------------------------------------ */
/* Manche réclamée                                                     */
/* ------------------------------------------------------------------ */

describe('manche réclamée (R73 bis, R81 bis)', () => {
  it('simultané : seul celui qui est à court d’essais peut réclamer, et il gagne la manche', () => {
    const opened = run(start({ essais: 8 }), [
      [0, code(0, 1, 2, 3)],
      [1, code(3, 2, 1, 0)],
    ]).state;
    // Personne n'est à sec : on se dispute la course, rien à réclamer.
    expect(claimableBy(opened, 0)).toBe(false);
    expect(claimableBy(opened, 1)).toBe(false);

    const dry = run(opened, repeat(0, guess(5, 5, 5, 5), 8)).state;
    expect(isDone(dry, 0)).toBe(true);
    expect(claimableBy(dry, 0)).toBe(true);
    expect(claimableBy(dry, 1)).toBe(false);

    const step = claimRound(dry, 0);
    expect(types(step.events)).toEqual(['round-over']);
    expect(step.events[0]).toMatchObject({ type: 'round-over', winner: 0, claimedBy: 0 });
    expect(step.state.phase).toBe('round-over');
    expect(step.state.scores).toEqual([1, 0]);
    // Les deux codes sont révélés, comme à toute fin de manche (R101).
    expect(step.state.revealed).toEqual([true, true]);
  });

  it('alterné : le codeur réclame au décodeur qui dort', () => {
    const opened = run(start({ mode: 'alterne' }), [[0, code(0, 1, 2, 3)]]).state;
    expect(opened.phase).toBe('guessing');
    expect(claimableBy(opened, 0)).toBe(true);
    expect(claimableBy(opened, 1)).toBe(false);
    const step = claimRound(opened, 0);
    expect(step.events[0]).toMatchObject({ type: 'round-over', winner: 0, claimedBy: 0 });
  });

  it('la manche réclamée peut finir le match', () => {
    const opened = run(start({ manches: 1, essais: 8 }), [
      [0, code(0, 1, 2, 3)],
      [1, code(3, 2, 1, 0)],
      ...repeat(1, guess(5, 5, 5, 5), 8),
    ]).state;
    const step = claimRound(opened, 1);
    expect(types(step.events)).toEqual(['round-over', 'match-over']);
    expect(step.state.winner).toBe(1);
  });

  it('refuse hors de propos, sans rien changer', () => {
    const composing = start({});
    expect(() => claimRound(composing, 0)).toThrow(IllegalActionError);
    const opened = run(composing, [
      [0, code(0, 1, 2, 3)],
      [1, code(3, 2, 1, 0)],
    ]).state;
    const before = JSON.stringify(opened);
    expect(() => claimRound(opened, 0)).toThrow(IllegalActionError);
    expect(() => claimRound(opened, 7)).toThrow(IllegalActionError);
    expect(JSON.stringify(opened)).toBe(before);
  });
});
