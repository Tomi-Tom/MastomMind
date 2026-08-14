/**
 * Vue d'un joueur sur la partie. Point de sécurité central du jeu.
 *
 * **Le code secret n'est jamais envoyé au décodeur avant la fin de la manche**
 * (R98). `viewFor` est le seul chemin de sortie de l'état (R100, D15) : une
 * seule fonction à auditer, une seule à tester.
 *
 * Elle est écrite comme une **projection explicite**, champ par champ, et
 * jamais comme une copie de `GameState` amputée de deux clés. La différence est
 * essentielle : le jour où l'on ajoutera un champ à `GameState`, une projection
 * par omission le laisserait fuiter en silence, alors qu'une projection
 * explicite l'ignore par défaut.
 *
 * Ce qu'un joueur a le droit de voir :
 *  - son propre code, dès qu'il l'a soumis (R104) ;
 *  - toutes les propositions faites sur son propre code, contenu et marques
 *    compris — il en connaît déjà la solution, la fuite est nulle et c'est ce
 *    qui rend le duel lisible (R105, D14) ;
 *  - ses propres propositions et leurs marques, et le nombre de propositions
 *    déjà faites par l'adversaire (R106) ;
 *  - les codes révélés, c'est-à-dire ceux du temps 1 après le temps 1 (R103) et
 *    tous à la fin de la manche (R101).
 */

import {
  attemptLimit,
  attemptsLeft,
  attemptsOf,
  codersFor,
  crackedIn,
  decodersFor,
  hasCracked,
  isExhausted,
} from './rules.js';
import {
  ALL_SEATS,
  elementAt,
  opponentOf,
  type Attempt,
  type GameState,
  type Phase,
  type RoomOptions,
} from './types.js';

export interface GameView {
  /** Siège du destinataire (R2). */
  seat: number;
  /** Options figées pour tout le match (R14). */
  options: RoomOptions;
  phase: Phase;
  /** Numéro de la manche courante ; il ne bouge pas après une manche nulle (R94). */
  round: number;
  /** Temps courant du mode alterné : `0` ou `1`. Toujours `0` en simultané. */
  leg: number;
  /**
   * Codes par siège composeur (R102).
   *
   * `codes[seat]` est le sien, visible dès la soumission (R104).
   * `codes[1 - seat]` est **celui qu'il doit deviner** : il reste `null` tant
   * que la manche n'est pas finie (R98). C'est la seule ligne de ce fichier qui
   * compte vraiment.
   */
  codes: (number[] | null)[];
  /** Qui a déjà soumis son code, sans jamais dire quoi (R124). */
  submitted: boolean[];
  /** Sièges qui doivent composer maintenant ; vide hors phase `'composing'` (R125). */
  coders: number[];
  /** Sièges qui cherchent maintenant ; vide hors phase `'guessing'`. */
  decoders: number[];
  /** Ses propres propositions et leurs marques (R106). */
  myAttempts: Attempt[];
  /** Les propositions faites sur son propre code, contenu compris (R105). */
  attemptsOnMyCode: Attempt[];
  /** Essais consommés, par siège : un simple décompte, jamais un contenu (R106). */
  attemptsUsed: number[];
  /** Essais accordés, par siège (R22, R84). */
  attemptsAllowed: number[];
  /** Essais restants, par siège. */
  attemptsRemaining: number[];
  /** Qui a trouvé, et en combien d'essais ; `null` s'il n'a pas trouvé (R128). */
  crackedIn: (number | null)[];
  /** Qui a consommé tous ses essais sans trouver (R73). */
  exhausted: boolean[];
  /** Qui a demandé la manche suivante (R97). */
  ready: boolean[];
  /** Manches gagnées, par siège (R93). */
  scores: number[];
  /** Manches à gagner pour emporter le match (R91). */
  target: number;
  /** Vainqueur de la manche close, `null` si nulle. */
  roundWinner: number | null;
  /** Vainqueur du match, `null` tant qu'il n'est pas joué (R95). */
  winner: number | null;
  /** Ce siège peut-il soumettre un code ici et maintenant ? */
  canSubmitCode: boolean;
  /** Ce siège peut-il proposer ici et maintenant ? */
  canGuess: boolean;
  /** Ce siège peut-il demander la manche suivante ? */
  canReady: boolean;
}

/** Copie défensive d'un historique : la vue ne partage aucune référence. */
function copyAttempts(attempts: readonly Attempt[]): Attempt[] {
  return attempts.map((attempt) => ({
    guess: [...attempt.guess],
    mark: { exact: attempt.mark.exact, colour: attempt.mark.colour },
  }));
}

export function viewFor(state: GameState, seat: number): GameView {
  // Un siège inexistant est une erreur d'appelant, pas un état de jeu.
  elementAt(state.attempts, seat, 'siège');
  const other = opponentOf(seat);
  const composing = state.phase === 'composing';
  const guessing = state.phase === 'guessing';

  return {
    seat,
    options: { ...state.options },
    phase: state.phase,
    round: state.round,
    leg: state.leg,
    codes: state.codes.map((code, owner) => {
      if (code === null) return null;
      // Son propre code, toujours (R104). Celui de l'autre, seulement une fois
      // révélé (R101, R103). Aucune autre porte.
      const own = owner === seat;
      const open = elementAt(state.revealed, owner, 'révélation');
      return own || open ? [...code] : null;
    }),
    submitted: state.codes.map((code) => code !== null),
    coders: composing ? [...codersFor(state)] : [],
    decoders: guessing ? [...decodersFor(state)] : [],
    myAttempts: copyAttempts(attemptsOf(state, seat)),
    // Les propositions de l'adversaire portent sur MON code : les lui montrer
    // ne lui apprend rien qu'il ne sache déjà (R105).
    attemptsOnMyCode: copyAttempts(attemptsOf(state, other)),
    attemptsUsed: ALL_SEATS.map((each) => attemptsOf(state, each).length),
    attemptsAllowed: ALL_SEATS.map((each) => attemptLimit(state, each)),
    attemptsRemaining: ALL_SEATS.map((each) => attemptsLeft(state, each)),
    crackedIn: ALL_SEATS.map((each) => crackedIn(state, each)),
    exhausted: ALL_SEATS.map((each) => isExhausted(state, each)),
    ready: [...state.ready],
    scores: [...state.scores],
    target: Math.ceil(state.options.manches / 2),
    roundWinner: state.roundWinner,
    winner: state.winner,
    canSubmitCode:
      composing &&
      codersFor(state).includes(seat) &&
      elementAt(state.codes, seat, 'code') === null,
    canGuess:
      guessing &&
      decodersFor(state).includes(seat) &&
      !hasCracked(state, seat) &&
      !isExhausted(state, seat),
    canReady: state.phase === 'round-over' && !elementAt(state.ready, seat, 'siège'),
  };
}
