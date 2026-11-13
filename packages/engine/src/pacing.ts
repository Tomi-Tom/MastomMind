/**
 * Le tempo partagé de la table.
 *
 * Un seul exemplaire des durées d'affichage, pour les deux bouts du fil : le
 * client cadence sa révélation dessus, et le serveur s'en sert pour savoir
 * quand l'écran a fini de raconter un coup — le robot ne commence à réfléchir
 * qu'une fois sa proposition précédente lue, comme un joueur assis en face.
 *
 * ## L'ordre d'une révélation
 *
 * Une proposition se raconte en trois temps, **dans cet ordre et jamais un
 * autre** :
 *
 *  1. les **pions** se posent un à un, dans le sens de la lecture ;
 *  2. les **pastilles** s'allument une à une, après le dernier pion ;
 *  3. les **chiffres** (« 2 · 1 ») apparaissent après la dernière pastille.
 *
 * C'est tout le suspense du Mastermind : on voit ce qu'on a joué avant
 * d'apprendre ce que ça vaut. L'audit du 13 novembre a trouvé les chiffres
 * lisibles à 85 ms, avant même le deuxième pion : `revealSchedule` donne au
 * client les instants exacts pour que cela ne se reproduise plus.
 *
 * Le module est pur : ni horloge ni hôte. Il ne fait que des additions.
 */

import type { GameEvent } from './types.js';

/** Durées de la table, en millisecondes. */
export const PACE = {
  /** Écart entre deux pions d'une même proposition qui se posent. */
  pegStepMs: 70,
  /** Écart entre deux pastilles qui s'allument : elles se comptent une à une. */
  markStepMs: 55,
  /** Silence entre la dernière pastille et les deux chiffres. */
  countAfterMarksMs: 90,
  /** Le temps que les chiffres finissent d'apparaître (petit `scale` 0,8 → 1). */
  countPopMs: 160,
  /** Lecture d'une proposition révélée, avant le battement suivant. */
  guessReadMs: 450,
  /** Un code scellé : bref, mais l'adversaire doit voir que ça a bougé. */
  codeSubmittedMs: 520,
  /** Ouverture de manche ou de temps : qui compose, pour combien d'essais. */
  roundStartedMs: 900,
  /** Le code tombe : l'évènement le plus fort du jeu. */
  codeCrackedMs: 1100,
  /** Plus d'essais. */
  attemptsExhaustedMs: 900,
  /** Fin de manche : les deux codes se révèlent, il faut le temps de les lire. */
  roundOverMs: 1400,
  /** Fin de match : on tient l'écran avant le tableau final. */
  matchOverMs: 1600,
} as const;

/** Les instants d'une révélation, comptés depuis l'arrivée de la ligne. */
export interface RevealSchedule {
  /** Début de la pose de chaque pion, colonne par colonne. */
  pegsAt: number[];
  /** Début de l'allumage de chaque pastille, logements vides compris. */
  marksAt: number[];
  /** Apparition des deux chiffres : **après** la dernière pastille. */
  countAt: number;
  /** Tout est posé et lisible. */
  settledMs: number;
  /** Durée du battement entier : révélation, puis lecture. */
  holdMs: number;
}

/**
 * Instants de la révélation d'une proposition de `colonnes` pions.
 *
 * Les pastilles sont au nombre de `colonnes` (une par logement, vide ou non) :
 * c'est ce que dessine le client, et le bloc ne change jamais de largeur.
 */
export function revealSchedule(colonnes: number): RevealSchedule {
  const count = Math.max(1, Math.floor(colonnes));
  const pegsAt = Array.from({ length: count }, (_, index) => index * PACE.pegStepMs);
  const marksStart = count * PACE.pegStepMs;
  const marksAt = Array.from({ length: count }, (_, index) => marksStart + index * PACE.markStepMs);
  const countAt = marksStart + count * PACE.markStepMs + PACE.countAfterMarksMs;
  const settledMs = countAt + PACE.countPopMs;
  return { pegsAt, marksAt, countAt, settledMs, holdMs: settledMs + PACE.guessReadMs };
}

/** Temps d'affichage d'un évènement du moteur. Exhaustif par construction. */
export function eventHoldMs(event: GameEvent, colonnes: number): number {
  switch (event.type) {
    case 'guess-made':
      return revealSchedule(colonnes).holdMs;
    case 'code-submitted':
      return PACE.codeSubmittedMs;
    case 'round-started':
      return PACE.roundStartedMs;
    case 'code-cracked':
      return PACE.codeCrackedMs;
    case 'attempts-exhausted':
      return PACE.attemptsExhaustedMs;
    case 'round-over':
      return PACE.roundOverMs;
    case 'match-over':
      return PACE.matchOverMs;
  }
}

/**
 * Durée du récit d'un lot d'évènements : ce que l'écran met à le raconter.
 *
 * Le serveur ne voit pas l'écran ; il l'estime ici, avec les mêmes chiffres que
 * le client. Ne sert qu'à décaler le robot : aucune échéance de joueur ne
 * dépend de cette estimation.
 */
export function narrationMs(events: readonly GameEvent[], colonnes: number): number {
  let total = 0;
  for (const event of events) total += eventHoldMs(event, colonnes);
  return total;
}

/**
 * La réflexion du robot, en millisecondes.
 *
 * Un humain met de 10 à 30 s par essai : le robot de 0,7 s « mitraillait » et
 * cassait un code 4 × 6 en 4 s (audit, P1-2). La réflexion dépend maintenant
 * de ce qui reste à trouver, comme pour un humain : peu de candidats, on
 * conclut vite ; des centaines, on pèse.
 */
export const BOT_PACE = {
  /** Composer son propre code : médiane. */
  composeMs: 7_000,
  composeMinMs: 3_000,
  composeMaxMs: 20_000,
  /** Premier essai d'une manche : aucune information, on ouvre. */
  openingMs: 12_000,
  /** Médiane d'un essai quand il ne reste qu'un candidat. */
  guessBaseMs: 8_000,
  /** Médiane ajoutée par doublement du nombre de candidats. */
  guessPerBitMs: 3_000,
  /** Bornes d'un essai, bruit compris : de 8 à 40 s. */
  guessMinMs: 8_000,
  guessMaxMs: 40_000,
  /** Enchaîner la manche suivante, une fois les codes lus. */
  readyMs: 2_500,
  readyMinMs: 1_200,
  readyMaxMs: 8_000,
  /** Dispersion log-normale (écart type du logarithme). */
  sigma: 0.3,
} as const;
