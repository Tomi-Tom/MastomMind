/** La rangée au pouce : corriger une fiche ne doit jamais défaire les autres. */

import { describe, expect, it } from 'vitest';

import { brouillonVide, echanger, effacer, estPlein, placeVisee, poser, poserSur, remplir, retirer, toucher } from './brouillon.js';

const LIBRE = { doublons: true };
const UNIQUE = { doublons: false };

describe('poser', () => {
  it('remplit de gauche à droite', () => {
    let b = brouillonVide(3);
    for (const c of [2, 0, 2]) b = poser(b, c, LIBRE);
    expect(b.cases).toEqual([2, 0, 2]);
    expect(estPlein(b)).toBe(true);
    expect(placeVisee(b)).toBe(-1);
  });

  it('corrige une fiche en deux touches : la place, puis la couleur', () => {
    const b = poser(toucher(remplir([1, 2, 3, 4]), 1, LIBRE), 5, LIBRE);
    expect(b.cases).toEqual([1, 5, 3, 4]);
    expect(b.vise).toBeNull();
  });

  it('accepte l’ordre inverse sur une rangée pleine : la couleur, puis la place', () => {
    const prise = poser(remplir([1, 2, 3]), 0, LIBRE);
    expect(prise.cases).toEqual([1, 2, 3]);
    expect(prise.prise).toBe(0);
    expect(toucher(prise, 2, LIBRE).cases).toEqual([1, 2, 0]);
  });

  it('échange au lieu de dédoubler quand les répétitions sont interdites', () => {
    expect(poserSur(remplir([1, 2, 3]), 3, 0, UNIQUE).cases).toEqual([3, 2, 1]);
    expect(poserSur(remplir([1, 2, 3]), 3, 0, LIBRE).cases).toEqual([3, 2, 3]);
  });
});

describe('reprendre, retirer, échanger', () => {
  it('vide une place touchée deux fois, et la garde visée', () => {
    const b = toucher(toucher(remplir([1, 2, 3]), 0, LIBRE), 0, LIBRE);
    expect(b.cases).toEqual([null, 2, 3]);
    expect(placeVisee(b)).toBe(0);
  });

  it('retire la place visée, sinon la dernière posée', () => {
    expect(effacer(toucher(remplir([1, 2, 3]), 1, LIBRE)).cases).toEqual([1, null, 3]);
    expect(effacer(remplir([1, 2, 3])).cases).toEqual([1, 2, null]);
  });

  it('échange deux places, même vers un trou', () => {
    expect(echanger(remplir([1, 2, 3]), 0, 2).cases).toEqual([3, 2, 1]);
    expect(echanger(retirer(remplir([1, 2, 3]), 2), 0, 2).cases).toEqual([null, 2, 1]);
  });
});
