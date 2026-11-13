/**
 * Le tempo de la révélation, côté écran.
 *
 * Les instants viennent du moteur (`revealSchedule`, `PACE`) : le serveur s'en
 * sert pour savoir quand l'écran a fini de raconter un coup, l'écran pour le
 * raconter. Un seul exemplaire des chiffres, donc, et un seul ordre :
 *
 *  1. les **pions** de la proposition se posent un à un ;
 *  2. les **pastilles** (pions noirs et blancs du Train) s'allument une à une ;
 *  3. les **chiffres** apparaissent à `countAt`, avec un `scale` de 0,8 à 1.
 *
 * Le mouvement réduit comprime tout du même facteur (`REDUCED_TEMPO`) : l'ordre
 * est une information, il ne disparaît jamais.
 */

import { PACE, revealSchedule } from '@mastommind/engine';

import { prefersReducedMotion, REDUCED_TEMPO } from '../anim/tokens.js';

export interface Revelation {
  /** Début de la pose de chaque pion, colonne par colonne (ms). */
  pegsAt: number[];
  /** Début de l'allumage de chaque pastille, logements muets compris (ms). */
  marksAt: number[];
  /** Apparition des deux chiffres, après la dernière pastille (ms). */
  countAt: number;
  /** Durée de l'apparition des chiffres (`scale` 0,8 → 1). */
  countPopMs: number;
  /** Tout est posé. */
  settledMs: number;
}

const scale = (ms: number, tempo: number): number => Math.round(ms * tempo);

/** Les instants de la révélation d'une proposition de `colonnes` pions. */
export function revelation(colonnes: number, tempo = 1): Revelation {
  const s = revealSchedule(colonnes);
  return {
    pegsAt: s.pegsAt.map((ms) => scale(ms, tempo)),
    marksAt: s.marksAt.map((ms) => scale(ms, tempo)),
    countAt: scale(s.countAt, tempo),
    countPopMs: scale(PACE.countPopMs, tempo),
    settledMs: scale(s.settledMs, tempo),
  };
}

/** Le tempo d'affichage : celui que la file d'affichage applique aussi. */
export function tempoAffichage(): number {
  return prefersReducedMotion() ? REDUCED_TEMPO : 1;
}
