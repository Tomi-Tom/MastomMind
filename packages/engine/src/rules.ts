/**
 * Règles élémentaires : domaines d'options, validation, rôles, décompte.
 *
 * Ce module ne fait aucune transition. Il répond à des questions — « cette
 * proposition est-elle recevable ? », « qui compose maintenant ? », « combien
 * d'essais reste-t-il ? » — et `game.ts` s'en sert pour décider. Le partage est
 * volontaire : `views.ts` et `bot.ts` posent exactement les mêmes questions, et
 * doivent obtenir exactement les mêmes réponses que la machine à états.
 */

import { isCracked, mark } from './mark.js';
import {
  elementAt,
  IllegalActionError,
  opponentOf,
  type Attempt,
  type GameMode,
  type GameState,
  type Rng,
  type RoomOptions,
} from './types.js';

/* ------------------------------------------------------------------ */
/* Domaines d'options (R15)                                            */
/* ------------------------------------------------------------------ */

export const MODE_VALUES: readonly GameMode[] = ['simultane', 'alterne'];
/** Toujours impair : un match doit pouvoir désigner un vainqueur (R17, R90). */
export const MANCHES_VALUES: readonly number[] = [1, 3, 5, 7];
export const COLONNES_VALUES: readonly number[] = [3, 4, 5, 6];
export const COULEURS_VALUES: readonly number[] = [4, 5, 6, 7, 8];
export const ESSAIS_VALUES: readonly number[] = [8, 10, 12, 15];

/** Identifiants des options, dans l'ordre d'affichage du salon (R15). */
export const OPTION_IDS: readonly (keyof RoomOptions)[] = [
  'mode',
  'manches',
  'colonnes',
  'couleurs',
  'essais',
  'doublons',
];

/* ------------------------------------------------------------------ */
/* Validation d'un code et d'une proposition                           */
/* ------------------------------------------------------------------ */

/**
 * Valide une suite de couleurs venue du réseau et en rend une copie propre.
 *
 * On recopie plutôt que d'accepter le tableau reçu : le client garde une
 * référence sur ce qu'il a envoyé, et un moteur qui la stockerait telle quelle
 * laisserait un tiers muter l'état après coup. La copie est la frontière.
 *
 * Le moteur valide **toute** action, y compris celles qui viennent du serveur
 * (R122) : il ne fait confiance à aucun appelant.
 */
export function validateSequence(
  values: unknown,
  options: RoomOptions,
  label: string,
): number[] {
  if (!Array.isArray(values) || values.length !== options.colonnes) {
    throw new IllegalActionError(
      'BAD_LENGTH',
      `${label} : ${String(options.colonnes)} colonnes attendues`,
    );
  }
  // `Array.isArray` ne dit rien du contenu : on le relit en `unknown` pour que
  // le compilateur exige la vérification ci-dessous, valeur par valeur.
  const items: readonly unknown[] = values;
  const clean: number[] = [];
  for (const value of items) {
    // `Number.isInteger` refuse d'un coup `NaN`, l'infini, les décimaux, et
    // `typeof` refuse `null`, `undefined` et les chaînes numériques (R111).
    if (
      typeof value !== 'number' ||
      !Number.isInteger(value) ||
      value < 0 ||
      value >= options.couleurs
    ) {
      throw new IllegalActionError(
        'BAD_COLOUR',
        `${label} : couleur hors domaine 0..${String(options.couleurs - 1)}`,
      );
    }
    clean.push(value);
  }
  if (!options.doublons && new Set(clean).size !== clean.length) {
    throw new IllegalActionError(
      'DUPLICATE_FORBIDDEN',
      `${label} : les couleurs répétées sont interdites`,
    );
  }
  return clean;
}

/** Variante non levante de `validateSequence`, pour l'interface et les tests. */
export function isValidSequence(values: unknown, options: RoomOptions): boolean {
  try {
    validateSequence(values, options, 'code');
    return true;
  } catch {
    return false;
  }
}

/**
 * Tire un code au hasard, conforme aux options.
 *
 * Le moteur ne s'en sert **jamais** pour composer à la place d'un joueur
 * (R145) : c'est un outil pour le robot, les tests et le mode démonstration.
 */
export function randomCode(options: RoomOptions, rng: Rng): number[] {
  if (options.doublons) {
    return Array.from({ length: options.colonnes }, () => rng.nextInt(options.couleurs));
  }
  // Sans doublon, un code est un arrangement : on mélange la réserve de
  // couleurs et on en prend le début. `sanitizeOptions` garantit qu'il y en a
  // assez (R18, R19), donc ce tirage aboutit toujours.
  const pool = Array.from({ length: options.couleurs }, (_, colour) => colour);
  for (let index = 0; index < options.colonnes; index += 1) {
    const pick = index + rng.nextInt(pool.length - index);
    const here = elementAt(pool, index, 'couleur');
    pool[index] = elementAt(pool, pick, 'couleur');
    pool[pick] = here;
  }
  return pool.slice(0, options.colonnes);
}

/** Nombre de codes possibles : utile au robot et à l'affichage de difficulté. */
export function countCodes(options: RoomOptions): number {
  if (options.doublons) return options.couleurs ** options.colonnes;
  let total = 1;
  for (let index = 0; index < options.colonnes; index += 1) {
    total *= options.couleurs - index;
  }
  return total;
}

/* ------------------------------------------------------------------ */
/* Rôles du temps courant                                              */
/* ------------------------------------------------------------------ */

/**
 * Sièges qui composent pendant le temps courant (R125).
 *
 * Simultané : les deux, en même temps et sans ordre imposé (R65). Alterné :
 * le codeur du temps courant seulement (R78) — l'autre n'a rien à jouer, et
 * toute action de sa part est illégale (R116).
 */
export function codersFor(state: GameState): readonly number[] {
  if (state.options.mode === 'simultane') return [0, 1];
  return [state.leg === 0 ? state.firstCoder : opponentOf(state.firstCoder)];
}

/** Sièges qui cherchent pendant le temps courant. Miroir exact de `codersFor`. */
export function decodersFor(state: GameState): readonly number[] {
  if (state.options.mode === 'simultane') return [0, 1];
  return [state.leg === 0 ? opponentOf(state.firstCoder) : state.firstCoder];
}

/**
 * Code cherché par ce siège : celui composé par l'adversaire (R102).
 *
 * `null` tant que l'adversaire n'a rien soumis. Cette fonction lit le secret :
 * elle est réservée au moteur, `viewFor` ne l'appelle jamais.
 */
export function targetCodeOf(state: GameState, seat: number): readonly number[] | null {
  return elementAt(state.codes, opponentOf(seat), 'code');
}

/* ------------------------------------------------------------------ */
/* Décompte des essais                                                 */
/* ------------------------------------------------------------------ */

/** Propositions déjà faites par ce siège dans la manche courante (R11). */
export function attemptsOf(state: GameState, seat: number): readonly Attempt[] {
  return elementAt(state.attempts, seat, 'siège');
}

/**
 * Ce siège a-t-il trouvé le code qu'il cherche ?
 *
 * Se déduit de la dernière marque : `exact === colonnes` est le seul critère
 * (R52). Aucun drapeau à maintenir, donc aucun drapeau à désynchroniser.
 */
export function hasCracked(state: GameState, seat: number): boolean {
  const attempts = attemptsOf(state, seat);
  const last = attempts[attempts.length - 1];
  return last !== undefined && isCracked(last.mark, state.options.colonnes);
}

/**
 * Essais accordés à ce siège dans la manche courante.
 *
 * Simultané : `essais` pour chacun (R22). Alterné : `essais` pour le décodeur
 * du temps 1 (R81) ; pour celui du temps 2, `min(essais, k)` où `k` est le
 * nombre d'essais du premier s'il a trouvé (R84, D11) — au-delà, le second ne
 * peut plus ni gagner ni égaliser, le faire jouer ne servirait qu'à faire
 * attendre. Si le premier n'a pas trouvé, le second a ses essais complets
 * (R85).
 */
export function attemptLimit(state: GameState, seat: number): number {
  const { essais, mode } = state.options;
  if (mode === 'simultane' || seat !== state.firstCoder) return essais;
  const first = opponentOf(state.firstCoder);
  return hasCracked(state, first) ? Math.min(essais, attemptsOf(state, first).length) : essais;
}

/** Essais restants à ce siège ; `0` dès qu'il a trouvé. */
export function attemptsLeft(state: GameState, seat: number): number {
  if (hasCracked(state, seat)) return 0;
  return Math.max(0, attemptLimit(state, seat) - attemptsOf(state, seat).length);
}

/** Ce siège a consommé tous ses essais sans trouver (R73). */
export function isExhausted(state: GameState, seat: number): boolean {
  return !hasCracked(state, seat) && attemptsOf(state, seat).length >= attemptLimit(state, seat);
}

/** Ce siège n'a plus rien à proposer, qu'il ait trouvé ou épuisé (R115). */
export function isDone(state: GameState, seat: number): boolean {
  return hasCracked(state, seat) || isExhausted(state, seat);
}

/**
 * Nombre d'essais consommés par ce siège s'il a trouvé, `null` sinon.
 *
 * C'est la mesure qui départage les deux temps du mode alterné (R86 à R89).
 */
export function crackedIn(state: GameState, seat: number): number | null {
  return hasCracked(state, seat) ? attemptsOf(state, seat).length : null;
}

/* ------------------------------------------------------------------ */
/* Marquage d'une proposition dans le contexte d'une partie            */
/* ------------------------------------------------------------------ */

/**
 * Marque une proposition validée contre le code cherché par ce siège.
 *
 * Passe par `mark` sans rien y ajouter : il n'existe qu'une seule définition du
 * marquage dans tout le projet, et c'est celle que les tests attaquent.
 */
export function markFor(state: GameState, seat: number, guess: readonly number[]): Attempt {
  const target = targetCodeOf(state, seat);
  if (target === null) {
    // Impossible en phase `guessing` : on n'y entre que tous codes soumis
    // (R67, R83). Une exception ici signale un bug du moteur, pas du joueur.
    throw new Error(`aucun code à chercher pour le siège ${String(seat)}`);
  }
  return { guess: [...guess], mark: mark(target, guess) };
}
