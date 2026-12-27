/**
 * La rangée qu'on bâtit au pouce : poser, viser, échanger, retirer.
 *
 * Une règle de plus qu'au clavier : toucher une place la **vise**, et la
 * prochaine couleur s'y pose. Corriger une fiche prend donc deux touches, sans
 * défaire le reste. Toucher deux fois la même place la vide.
 */

import type { RoomOptions } from '@mastommind/engine';

import { emptyDraft, eraseLast, isDraftFull, nextSlot, setSlot, type Draft } from '../lib/duel.js';

export interface Brouillon {
  readonly cases: Draft;
  /** La place choisie par le joueur ; `null` : la première libre. */
  readonly vise: number | null;
  /** Une couleur prise sur une rangée pleine : elle attend qu'on lui montre sa place. */
  readonly prise: number | null;
}

type Regle = Pick<RoomOptions, 'doublons'>;

export function brouillonVide(colonnes: number): Brouillon {
  return { cases: emptyDraft(colonnes), vise: null, prise: null };
}

/** Où tombera la prochaine couleur, ou `-1` si la rangée est pleine et que rien n'est visé. */
export function placeVisee(b: Brouillon): number {
  return b.vise ?? nextSlot(b.cases);
}

/**
 * Pose une couleur à une place précise.
 *
 * Sans répétition permise, une couleur déjà posée ailleurs ne se dédouble pas :
 * les deux places s'échangent.
 */
export function poserSur(b: Brouillon, couleur: number, place: number, regle: Regle): Brouillon {
  if (place < 0 || place >= b.cases.length) return b;
  let cases = b.cases;
  if (!regle.doublons) {
    const deja = cases.indexOf(couleur);
    if (deja >= 0 && deja !== place) cases = setSlot(cases, deja, cases[place] ?? null);
  }
  return { cases: setSlot(cases, place, couleur), vise: null, prise: null };
}

export function poser(b: Brouillon, couleur: number, regle: Regle): Brouillon {
  const place = placeVisee(b);
  if (place < 0) return { ...b, prise: b.prise === couleur ? null : couleur };
  return poserSur(b, couleur, place, regle);
}

export function toucher(b: Brouillon, place: number, regle: Regle): Brouillon {
  if (b.prise !== null) return poserSur(b, b.prise, place, regle);
  if (b.vise === place) return { cases: setSlot(b.cases, place, null), vise: place, prise: null };
  return { ...b, vise: place };
}

export function echanger(b: Brouillon, de: number, vers: number): Brouillon {
  if (de === vers) return b;
  const cases = setSlot(setSlot(b.cases, vers, b.cases[de] ?? null), de, b.cases[vers] ?? null);
  return { cases, vise: null, prise: null };
}

export function retirer(b: Brouillon, place: number): Brouillon {
  return { cases: setSlot(b.cases, place, null), vise: null, prise: null };
}

/** Le bouton « Retirer » : la place visée d'abord, sinon la dernière posée. */
export function effacer(b: Brouillon): Brouillon {
  if (b.vise !== null && (b.cases[b.vise] ?? null) !== null) {
    return { cases: setSlot(b.cases, b.vise, null), vise: b.vise, prise: null };
  }
  return { cases: eraseLast(b.cases), vise: null, prise: null };
}

export function remplir(code: readonly number[]): Brouillon {
  return { cases: [...code], vise: null, prise: null };
}

export function estPlein(b: Brouillon): boolean {
  return isDraftFull(b.cases);
}
