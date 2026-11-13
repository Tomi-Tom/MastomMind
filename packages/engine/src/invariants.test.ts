/**
 * Filet de sécurité principal du projet.
 *
 * On joue 2000 matchs complets, à graine fixe, sur **toutes** les combinaisons
 * d'options valides du domaine (R15), et on vérifie à chaque action que le
 * moteur respecte ses propres invariants. Un scénario écrit à la main teste ce
 * qu'on a pensé à écrire ; ce fuzz teste le reste.
 *
 * Les deux joueurs sont des robots qui ne voient que leur `GameView` : aucun
 * n'a accès au code cherché. C'est ce qui rend le fuzz honnête, et c'est aussi
 * un contrôle de plus — un robot qui n'a plus aucun code compatible dénonce un
 * marquage incohérent, et `chooseGuess` lève alors.
 *
 * Les vérifications de boucle passent par `invariant` et non par `expect` :
 * plusieurs centaines de milliers d'assertions par exécution, le matcher
 * coûterait alors bien plus cher que le moteur lui-même. `expect` reste là où
 * il éclaire un échec, en fin de match.
 */

import { describe, expect, it } from 'vitest';

import { chooseAction, type BotMemory } from './bot.js';
import { applyAction, createGame, sanitizeOptions, winThreshold } from './game.js';
import { mark } from './mark.js';
import {
  attemptLimit,
  attemptsOf,
  COLONNES_VALUES,
  COULEURS_VALUES,
  countCodes,
  decodersFor,
  ESSAIS_VALUES,
  hasCracked,
  isValidSequence,
  MANCHES_VALUES,
  MODE_VALUES,
} from './rules.js';
import { ALL_SEATS, opponentOf, type GameEvent, type GameState, type RoomOptions } from './types.js';
import { viewFor } from './views.js';

function invariant(condition: boolean, message: string): void {
  if (!condition) throw new Error(`Invariant violé : ${message}`);
}

/* ------------------------------------------------------------------ */
/* Le domaine complet des options                                      */
/* ------------------------------------------------------------------ */

/**
 * Toutes les combinaisons valides, après assainissement et dédoublonnage.
 *
 * On part du produit brut du domaine R15 et on le passe par `sanitizeOptions` :
 * la correction R19 rabat plusieurs entrées sur la même sortie, il ne reste que
 * les combinaisons réellement jouables.
 */
function validCombinations(): RoomOptions[] {
  const seen = new Map<string, RoomOptions>();
  for (const mode of MODE_VALUES) {
    for (const manches of MANCHES_VALUES) {
      for (const colonnes of COLONNES_VALUES) {
        for (const couleurs of COULEURS_VALUES) {
          for (const essais of ESSAIS_VALUES) {
            for (const doublons of [true, false]) {
              const options = sanitizeOptions({
                mode,
                manches,
                colonnes,
                couleurs,
                essais,
                doublons,
              });
              seen.set(JSON.stringify(options), options);
            }
          }
        }
      }
    }
  }
  return [...seen.values()];
}

const COMBINATIONS = validCombinations();
const MATCHES = 2000;
/** Découpage en lots : un seul test de 2000 matchs ne rend aucun compte. */
const BATCH = 100;
/**
 * Rendre la main au fil de Vitest entre deux matchs.
 *
 * Un lot synchrone de plusieurs dizaines de secondes privait le fil du worker
 * de toute respiration : sur une machine chargée, le canal de compte rendu
 * expirait (`Timeout calling "onTaskUpdate"`) et `npm test` sortait en erreur
 * alors que tout passait (audit, P2-8). Un `setImmediate` par match suffit, et
 * ne coûte rien.
 */
function breathe(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}
/** Borne dure sur le nombre d'actions, pour ne jamais boucler sans fin. */
const MAX_ACTIONS = 40_000;
/** Une suite de manches nulles est possible mais rarissime : on la borne. */
const MAX_ROUNDS = 300;

/* ------------------------------------------------------------------ */
/* Invariants d'état                                                   */
/* ------------------------------------------------------------------ */

function checkState(state: GameState): void {
  const { options } = state;
  const threshold = winThreshold(options.manches);

  invariant(state.scores.length === 2, 'score mal formé');
  for (const seat of ALL_SEATS) {
    const score = state.scores[seat] ?? -1;
    invariant(Number.isInteger(score) && score >= 0, 'score négatif ou non entier');
    invariant(score <= threshold, 'score au-delà du seuil de victoire');

    const code = state.codes[seat];
    if (code !== null && code !== undefined) {
      invariant(isValidSequence(code, options), 'code hors domaine dans l’état');
    }

    // R22, R84 : jamais plus de propositions que d'essais accordés.
    const used = attemptsOf(state, seat).length;
    invariant(used <= attemptLimit(state, seat), 'plus de propositions que d’essais');

    // P1, P2 : chaque marque conservée respecte l'invariant central.
    for (const attempt of attemptsOf(state, seat)) {
      const { exact, colour } = attempt.mark;
      invariant(exact >= 0 && colour >= 0, 'marque négative');
      invariant(exact + colour <= options.colonnes, 'P2 violé dans l’historique');
      invariant(attempt.guess.length === options.colonnes, 'proposition de mauvaise longueur');
      // La marque conservée est bien celle que `mark` recalcule.
      const target = state.codes[opponentOf(seat)];
      if (target !== null && target !== undefined) {
        const again = mark(target, attempt.guess);
        invariant(
          again.exact === exact && again.colour === colour,
          'marque conservée différente de la marque recalculée',
        );
      }
    }

    // R52 : seule la dernière proposition peut être la bonne — au-delà, le
    // décodeur aurait dû être arrêté.
    const attempts = attemptsOf(state, seat);
    for (let index = 0; index + 1 < attempts.length; index += 1) {
      const attempt = attempts[index];
      invariant(attempt !== undefined && attempt.mark.exact < options.colonnes, 'a joué après avoir trouvé');
    }
  }

  // R94 : le compteur de manches n'avance que sur une manche décisive. En
  // cours de manche, on joue la (décidées + 1)-ième ; une fois close, elle est
  // comptée si elle a fait un vainqueur, et pas autrement.
  const decided = (state.scores[0] ?? 0) + (state.scores[1] ?? 0);
  const expected =
    state.phase === 'match-over' || (state.phase === 'round-over' && state.roundWinner !== null)
      ? decided
      : decided + 1;
  invariant(state.round >= 1 && state.round <= options.manches, 'numéro de manche hors bornes');
  invariant(state.round === expected, 'numéro de manche incohérent avec le score');

  invariant(state.leg === 0 || state.leg === 1, 'temps hors bornes');
  invariant(options.mode === 'alterne' || state.leg === 0, 'temps 2 en mode simultané');

  if (state.phase === 'match-over') {
    invariant(state.winner !== null, 'match terminé sans vainqueur');
    invariant((state.scores[state.winner ?? 0] ?? 0) === threshold, 'vainqueur sans le seuil');
  } else {
    invariant(state.winner === null, 'vainqueur désigné avant la fin');
  }
}

/** Aucune vue ne porte le code cherché tant que la manche n'est pas finie (R98). */
function checkViews(state: GameState): void {
  for (const seat of ALL_SEATS) {
    const view = viewFor(state, seat);
    const other = opponentOf(seat);
    if (state.revealed[other] !== true) {
      invariant(view.codes[other] === null, 'le code cherché est exposé dans la vue');
    }
    invariant(view.seat === seat, 'vue attribuée au mauvais siège');
    invariant(view.myAttempts.length === attemptsOf(state, seat).length, 'historique tronqué');
  }
}

/** Les événements décrivent bien ce qui vient de se produire (R62, R123). */
function checkEvents(before: GameState, after: GameState, events: readonly GameEvent[]): void {
  const colonnes = before.options.colonnes;
  for (const event of events) {
    switch (event.type) {
      case 'guess-made':
        invariant(event.guess.length === colonnes, 'proposition annoncée de mauvaise longueur');
        invariant(event.mark.exact + event.mark.colour <= colonnes, 'P2 violé dans l’événement');
        invariant(event.index === attemptsOf(before, event.seat).length, 'index de proposition faux');
        break;
      case 'code-cracked':
        // R128 : `attempts` compte les essais consommés, jamais un index.
        invariant(event.attempts === attemptsOf(after, event.seat).length, 'attempts incohérent');
        invariant(hasCracked(after, event.seat), 'code-cracked sans découverte');
        break;
      case 'attempts-exhausted':
        invariant(!hasCracked(after, event.seat), 'épuisement annoncé après découverte');
        break;
      case 'round-over':
        // R130 : tous les codes de la manche sont révélés.
        invariant(event.codes.length === 2, 'codes manquants à la révélation');
        invariant(
          after.revealed.every((flag) => flag),
          'manche close sans révélation',
        );
        break;
      case 'match-over':
        invariant(after.phase === 'match-over', 'match-over sans phase terminale');
        invariant(event.scores.length === 2, 'scores manquants');
        break;
      case 'round-started':
        invariant(event.codersSeat.length >= 1, 'manche ouverte sans codeur');
        invariant(after.phase === 'composing', 'manche ouverte hors composition');
        break;
      case 'code-submitted':
        // R124 : le siège, et rien d'autre. La forme du type le garantit déjà.
        invariant(after.codes[event.seat] !== null, 'soumission annoncée sans code');
        break;
    }
  }
}

/* ------------------------------------------------------------------ */
/* Un match complet                                                    */
/* ------------------------------------------------------------------ */

interface Outcome {
  options: RoomOptions;
  winner: number;
  scores: number[];
  rounds: number;
  actions: number;
}

function playMatch(index: number): Outcome {
  const options = COMBINATIONS[index % COMBINATIONS.length];
  invariant(options !== undefined, 'combinaison absente');
  if (options === undefined) throw new Error('combinaison absente');

  const rng = createSeededRngFor(index);
  let state = createGame({ options }, rng);
  const memories: (BotMemory | null)[] = [null, null];
  let actions = 0;
  let rounds = 1;

  while (state.phase !== 'match-over') {
    actions += 1;
    invariant(actions < MAX_ACTIONS, 'match sans fin');
    checkState(state);
    checkViews(state);
    const frozen = JSON.stringify(state);

    // On alterne le siège servi en premier : en duel, servir toujours le siège
    // 0 lui donnerait la course à chaque fois, et le siège 1 ne gagnerait
    // jamais une manche.
    const order = actions % 2 === 0 ? ALL_SEATS : [...ALL_SEATS].reverse();
    let played = false;
    for (const seat of order) {
      const view = viewFor(state, seat);
      const chosen = chooseAction(view, rng, memories[seat] ?? undefined);
      if (chosen.action === null) continue;
      memories[seat] = chosen.memory;

      const before = state;
      const step = applyAction(before, chosen.action, rng, seat);
      // R61 : l'état reçu n'a pas bougé d'un octet.
      invariant(JSON.stringify(before) === frozen, 'état muté par applyAction');
      // R63 : une action légale produit au moins un événement — sauf `ready`,
      // qui n'a pas d'événement dans la liste imposée (R123).
      invariant(
        step.events.length > 0 || chosen.action.type === 'ready',
        'action légale sans événement',
      );
      checkEvents(before, step.state, step.events);
      if (step.state.round !== before.round) rounds += 1;
      state = step.state;
      played = true;
      break;
    }
    invariant(played, `personne ne peut jouer en phase ${state.phase}`);
    invariant(rounds <= MAX_ROUNDS, 'trop de manches nulles enchaînées');
  }

  checkState(state);
  checkViews(state);
  const winner = state.winner;
  invariant(winner !== null, 'match terminé sans vainqueur');
  if (winner === null) throw new Error('match terminé sans vainqueur');
  return { options, winner, scores: [...state.scores], rounds: state.round, actions };
}

/** Graine par match : chaque index rejoue exactement la même partie. */
function createSeededRngFor(index: number): { nextInt(maxExclusive: number): number } {
  let state = (index * 2_654_435_761 + 12_345) >>> 0;
  return {
    nextInt(maxExclusive: number): number {
      if (!Number.isInteger(maxExclusive) || maxExclusive <= 0) {
        throw new RangeError(`Borne invalide : ${String(maxExclusive)}`);
      }
      state = (state + 0x6d2b79f5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * maxExclusive);
    },
  };
}

/* ------------------------------------------------------------------ */
/* Le fuzz                                                             */
/* ------------------------------------------------------------------ */

describe('invariants sur 2000 matchs complets', () => {
  it('couvre toutes les combinaisons d’options valides du domaine (R15, R19)', () => {
    // 2 modes × 4 manches × 4 essais = 32 cadres, multipliés par les couples
    // (colonnes, couleurs) jouables : 20 avec doublons, 17 sans — la correction
    // R19 rabat les autres. 32 × (20 + 17) = 1184.
    expect(COMBINATIONS).toHaveLength(1184);
    for (const options of COMBINATIONS) {
      expect(sanitizeOptions(options)).toEqual(options);
      if (!options.doublons) expect(options.couleurs).toBeGreaterThanOrEqual(options.colonnes);
      expect(countCodes(options)).toBeGreaterThan(0);
    }
  });

  it('R79 : en alterné, les deux sièges commencent codeurs selon la graine', () => {
    const firstCoders = new Set<number>();
    for (let index = 0; index < 40; index += 1) {
      const options = sanitizeOptions({ mode: 'alterne' });
      firstCoders.add(createGame({ options }, createSeededRngFor(index)).firstCoder);
    }
    expect([...firstCoders].sort()).toEqual([0, 1]);
  });

  for (let batch = 0; batch * BATCH < MATCHES; batch += 1) {
    const first = batch * BATCH;
    const last = Math.min(first + BATCH, MATCHES);
    it(`matchs ${String(first)}..${String(last - 1)} : chacun se termine proprement`, async () => {
      for (let index = first; index < last; index += 1) {
        await breathe();
        const outcome = playMatch(index);
        const threshold = winThreshold(outcome.options.manches);
        // R91, R95 : le vainqueur est celui qui atteint le seuil.
        expect(outcome.scores[outcome.winner]).toBe(threshold);
        // R92 : le perdant n'a pas pu l'atteindre.
        expect(outcome.scores[1 - outcome.winner]).toBeLessThan(threshold);
        // R94 : le nombre de manches jouées est exactement le total des
        // manches gagnées, les nulles n'en consomment aucune.
        expect(outcome.rounds).toBe((outcome.scores[0] ?? 0) + (outcome.scores[1] ?? 0));
        expect(outcome.rounds).toBeLessThanOrEqual(outcome.options.manches);
      }
    }, 300_000);
  }

  it('R144 : deux exécutions du même index donnent le même match', () => {
    expect(playMatch(7)).toEqual(playMatch(7));
    expect(playMatch(1_234)).toEqual(playMatch(1_234));
  });

  it('les deux modes et les deux sièges gagnent au fil du fuzz', async () => {
    const winners = new Set<string>();
    // Le pas de 61 est premier avec le nombre de combinaisons : il balaie les
    // deux modes, là où les 200 premiers index restent dans le premier bloc.
    for (let index = 0; index < 200; index += 1) {
      await breathe();
      const outcome = playMatch(index * 61);
      winners.add(`${outcome.options.mode}:${String(outcome.winner)}`);
    }
    expect([...winners].sort()).toEqual([
      'alterne:0',
      'alterne:1',
      'simultane:0',
      'simultane:1',
    ]);
    // 200 matchs dont les cadres les plus lourds (6 colonnes, 8 couleurs, 12
    // essais) : même délai que les lots ci-dessus, les 5 s par défaut ne
    // tiennent pas sur une machine chargée.
  }, 300_000);

  it('un décodeur ne dépasse jamais sa limite d’essais (R22, R84)', () => {
    // Contrôle ciblé du mode alterné : le temps 2 est plafonné par le temps 1.
    const options = sanitizeOptions({ mode: 'alterne', manches: 3, colonnes: 4, essais: 8 });
    const rng = createSeededRngFor(4_242);
    let state = createGame({ options }, rng);
    const memories: (BotMemory | null)[] = [null, null];
    let guard = 0;
    while (state.phase !== 'match-over') {
      invariant((guard += 1) < MAX_ACTIONS, 'match sans fin');
      if (state.phase === 'guessing' && state.leg === 1) {
        const decoder = decodersFor(state)[0] ?? 0;
        const first = opponentOf(state.firstCoder);
        if (hasCracked(state, first)) {
          expect(attemptLimit(state, decoder)).toBe(
            Math.min(options.essais, attemptsOf(state, first).length),
          );
        } else {
          expect(attemptLimit(state, decoder)).toBe(options.essais);
        }
      }
      let played = false;
      for (const seat of ALL_SEATS) {
        const chosen = chooseAction(viewFor(state, seat), rng, memories[seat] ?? undefined);
        if (chosen.action === null) continue;
        memories[seat] = chosen.memory;
        state = applyAction(state, chosen.action, rng, seat).state;
        played = true;
        break;
      }
      invariant(played, 'personne ne peut jouer');
    }
    expect(state.phase).toBe('match-over');
  });
});
