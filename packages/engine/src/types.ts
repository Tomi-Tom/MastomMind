/**
 * Types du domaine, partagés par le moteur, le serveur et le client.
 *
 * Tout ce qui décrit une partie tient ici, sans logique : les modules de règles
 * importent ce fichier, jamais l'inverse. C'est ce qui garantit l'absence de
 * cycle entre `rules`, `game`, `views` et `bot`.
 *
 * L'état est du JSON simple — aucune classe, aucune fonction, aucun cycle
 * (R147, D19) : on peut le sérialiser, le relire et le rejouer à l'identique.
 */

/**
 * Source d'aléa injectée. Le moteur ne connaît ni `Math.random` ni horloge
 * (R143) : à graine égale et suite d'actions égale, la partie se rejoue bit à
 * bit (R144).
 */
export interface Rng {
  nextInt(maxExclusive: number): number;
}

/**
 * Code machine d'une action illégale (R120).
 *
 * Le client affiche un message utile sans analyser du texte : la chaîne
 * `message` est là pour les journaux, `code` est le contrat.
 */
export type IllegalActionCode =
  /** Longueur de code ou de proposition différente de `colonnes` (R110). */
  | 'BAD_LENGTH'
  /** Valeur non entière, négative, hors domaine ou non numérique (R111). */
  | 'BAD_COLOUR'
  /** Couleur répétée alors que `doublons` est faux (R112). */
  | 'DUPLICATE_FORBIDDEN'
  /** Action incompatible avec la phase courante (R113, R117, R119). */
  | 'WRONG_PHASE'
  /** Siège qui n'a rien à jouer ici et maintenant (R116). */
  | 'NOT_YOUR_TURN'
  /** Second `submit-code` du même siège pour le même code (R114). */
  | 'ALREADY_SUBMITTED'
  /** Décodeur qui a déjà trouvé ou consommé tous ses essais (R115). */
  | 'NO_ATTEMPTS_LEFT'
  /** Siège absent, non entier, ou action non attribuée (R109). */
  | 'BAD_SEAT';

/**
 * Erreur d'action illégale : le serveur la traduit en message au client.
 *
 * Elle ne modifie rien et ne coûte rien : ni essai, ni manche (R108, R121).
 * C'est un défaut de protocole, pas un coup joué (D20).
 */
export class IllegalActionError extends Error {
  readonly code: IllegalActionCode;

  constructor(code: IllegalActionCode, message: string) {
    super(message);
    this.name = 'IllegalActionError';
    this.code = code;
  }
}

/**
 * Accès indexé sûr.
 *
 * `noUncheckedIndexedAccess` rend tout accès `T | undefined`. Plutôt que de
 * propager des `undefined` dans les règles ou de les masquer par une assertion
 * `!`, on lève : un index hors bornes est une erreur de programmation, jamais
 * un état de jeu.
 */
export function elementAt<T>(items: readonly T[], index: number, label: string): T {
  const value = items[index];
  if (value === undefined) {
    throw new RangeError(`${label} hors bornes : ${String(index)}`);
  }
  return value;
}

/** Deux joueurs, exactement (R1, D1). Aucune abstraction « n joueurs ». */
export const SEATS = 2;

/** Sièges existants, dans l'ordre (R2). */
export const ALL_SEATS: readonly number[] = Array.from({ length: SEATS }, (_, seat) => seat);

/** Siège adverse (R3). */
export function opponentOf(seat: number): number {
  return SEATS - 1 - seat;
}

/** Vrai si `seat` désigne un siège existant (R2). */
export function isSeat(seat: unknown): seat is number {
  return Number.isInteger(seat) && typeof seat === 'number' && seat >= 0 && seat < SEATS;
}

/** `'simultane'` : duel, personne n'attend (D2). `'alterne'` : chacun son tour. */
export type GameMode = 'simultane' | 'alterne';

/** Les six réglages du salon, et rien d'autre (R15). */
export interface RoomOptions {
  /** Mode de jeu ; le duel est le défaut (D2). */
  mode: GameMode;
  /** Match en N manches, toujours impair (R17). */
  manches: number;
  /** Longueur du code (R6). */
  colonnes: number;
  /** Nombre de couleurs : le domaine est `0..couleurs-1` (R4). */
  couleurs: number;
  /** Essais par code et par décodeur (R22). */
  essais: number;
  /** Couleurs répétables (R23, R24, D5). */
  doublons: boolean;
}

/** Les quatre phases d'une manche (R53). */
export type Phase = 'composing' | 'guessing' | 'round-over' | 'match-over';

/** Bien placé, mal placé. Deux nombres, jamais des positions (R30, H3). */
export interface Mark {
  readonly exact: number;
  readonly colour: number;
}

/** Une proposition et sa marque, telle qu'elle reste dans l'historique. */
export interface Attempt {
  readonly guess: readonly number[];
  readonly mark: Mark;
}

/**
 * État complet d'une partie.
 *
 * Il contient les codes secrets : c'est justement pourquoi il ne sort jamais du
 * serveur autrement que par `viewFor` (R100, D15).
 *
 * Volontairement minimal : tout ce qui se déduit ne s'y trouve pas. Le statut
 * d'un décodeur (a trouvé, a épuisé) se lit dans `attempts` (voir
 * `rules.hasCracked`), le nombre d'essais du temps 1 en mode alterné aussi. Un
 * champ dupliqué est un champ qui peut mentir.
 */
export interface GameState {
  readonly options: RoomOptions;
  readonly phase: Phase;
  /**
   * Numéro de la manche courante, à partir de `1`.
   *
   * Une manche nulle ne le fait pas avancer : on rejoue la même (R94, D9), et
   * l'interface continue d'afficher « manche 2 ».
   */
  readonly round: number;
  /** Temps courant en mode alterné : `0` ou `1`. Toujours `0` en simultané. */
  readonly leg: number;
  /** Codeur du temps 1 de la manche courante (R79). Sans objet en simultané. */
  readonly firstCoder: number;
  /** `codes[s]` : code composé par le siège `s`, `null` tant qu'il n'a rien soumis (R102). */
  readonly codes: readonly (readonly number[] | null)[];
  /** `revealed[s]` : le code composé par `s` est devenu public (R82, R101). */
  readonly revealed: readonly boolean[];
  /** `attempts[s]` : propositions du siège `s` sur le code qu'il cherche (R11). */
  readonly attempts: readonly (readonly Attempt[])[];
  /** `ready[s]` : ce siège a demandé la manche suivante (R97). */
  readonly ready: readonly boolean[];
  /** Manches gagnées, par siège (R93). */
  readonly scores: readonly number[];
  /** Vainqueur de la manche qui vient de se terminer, `null` si nulle. */
  readonly roundWinner: number | null;
  /** Vainqueur du match, `null` tant qu'il n'est pas joué (R95, R96). */
  readonly winner: number | null;
}

/** Les trois actions d'un joueur, et rien d'autre (R107). */
export type Action =
  | { type: 'submit-code'; code: number[] }
  | { type: 'guess'; guess: number[] }
  | { type: 'ready' };

/** Faits accomplis, dans l'ordre chronologique (R62, R123, R132). */
export type GameEvent =
  | { type: 'code-submitted'; seat: number }
  | { type: 'round-started'; round: number; codersSeat: number[] }
  | { type: 'guess-made'; seat: number; guess: number[]; mark: Mark; index: number }
  | { type: 'code-cracked'; seat: number; attempts: number }
  | { type: 'attempts-exhausted'; seat: number }
  | {
      type: 'round-over';
      round: number;
      winner: number | null;
      codes: number[][];
      /**
       * Présent quand la manche a été **réclamée** (R73 bis, R81 bis) : le siège
       * qui l'a réclamée, et qui la gagne. Absent dans tous les autres cas.
       */
      claimedBy?: number;
    }
  | { type: 'match-over'; winner: number | null; scores: number[] };

/** Résultat d'une transition : état neuf et événements survenus (R61). */
export interface GameStep {
  state: GameState;
  events: GameEvent[];
}
