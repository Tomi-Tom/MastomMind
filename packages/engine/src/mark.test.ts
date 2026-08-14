/**
 * Le marquage. C'est LE test du projet.
 *
 * Tous les cas nommés des règles y passent (R35 à R52), puis un fuzz de 20 000
 * paires vérifie les propriétés générales (P1 à P8) sur toutes les
 * combinaisons de longueur et de nombre de couleurs du domaine.
 *
 * Notation des règles : `R` `V` `B` `J` sont les couleurs `0` `1` `2` `3`.
 */

import { describe, expect, it } from 'vitest';

import { blanks, isCracked, mark } from './mark.js';
import { createSeededRng } from './rng.js';

const R = 0;
const V = 1;
const B = 2;
const J = 3;

describe('mark — cas nommés des règles', () => {
  it('R35 : code [R,R,V,B] / prop [R,V,R,J] → 1 bien placé, 2 mal placés', () => {
    expect(mark([R, R, V, B], [R, V, R, J])).toEqual({ exact: 1, colour: 2 });
  });

  it('R36 : code [R,V,B,J] / prop [R,R,R,R] → 1 bien placé, 0 mal placé', () => {
    expect(mark([R, V, B, J], [R, R, R, R])).toEqual({ exact: 1, colour: 0 });
  });

  it('R37 : code [R,R,R,R] / prop [R,V,B,J] → 1 bien placé, 0 mal placé (miroir de R36)', () => {
    expect(mark([R, R, R, R], [R, V, B, J])).toEqual({ exact: 1, colour: 0 });
  });

  it('R38 : code [R,V,B,J] / prop [V,R,J,B] → 0 bien placé, 4 mal placés', () => {
    expect(mark([R, V, B, J], [V, R, J, B])).toEqual({ exact: 0, colour: 4 });
  });

  it('R39 : code [R,R,V,V] / prop [V,V,R,R] → 0 bien placé, 4 mal placés', () => {
    expect(mark([R, R, V, V], [V, V, R, R])).toEqual({ exact: 0, colour: 4 });
  });

  it('R40 : identité → 4 bien placés', () => {
    expect(mark([R, V, B, J], [R, V, B, J])).toEqual({ exact: 4, colour: 0 });
  });

  it('R41 : identité monochrome → 4 bien placés', () => {
    expect(mark([R, R, R, R], [R, R, R, R])).toEqual({ exact: 4, colour: 0 });
  });

  it('R42 : aucune couleur commune → 0 et 0', () => {
    expect(mark([R, R, R, R], [V, V, V, V])).toEqual({ exact: 0, colour: 0 });
  });

  it('R43 : code [R,R,V,J] / prop [R,R,J,V] → 2 bien placés, 2 mal placés', () => {
    expect(mark([R, R, V, J], [R, R, J, V])).toEqual({ exact: 2, colour: 2 });
  });

  it('R44 : code [R,R,V,J] / prop [V,J,R,R] → 0 bien placé, 4 mal placés', () => {
    expect(mark([R, R, V, J], [V, J, R, R])).toEqual({ exact: 0, colour: 4 });
  });

  it('R45 : code [R,R,V,J] / prop [R,V,R,R] → 1 bien placé, 2 mal placés', () => {
    expect(mark([R, R, V, J], [R, V, R, R])).toEqual({ exact: 1, colour: 2 });
  });

  it('R46 : code [R,V,V,V] / prop [V,R,R,R] → 0 bien placé, 2 mal placés', () => {
    expect(mark([R, V, V, V], [V, R, R, R])).toEqual({ exact: 0, colour: 2 });
  });

  it('R47 : code [R,R,V,V] / prop [R,V,V,R] → 2 bien placés, 2 mal placés', () => {
    expect(mark([R, R, V, V], [R, V, V, R])).toEqual({ exact: 2, colour: 2 });
  });

  it('R48 : code [R,V,V,B] / prop [V,V,R,R] → 1 bien placé, 2 mal placés', () => {
    expect(mark([R, V, V, B], [V, V, R, R])).toEqual({ exact: 1, colour: 2 });
  });

  it('R49 : sur 3 colonnes, code [R,R,V] / prop [V,R,R] → 1 bien placé, 2 mal placés', () => {
    expect(mark([R, R, V], [V, R, R])).toEqual({ exact: 1, colour: 2 });
  });

  it('R50 : sur 6 colonnes, code [R,R,R,V,V,B] / prop [R,V,B,R,R,R] → 1 et 4', () => {
    expect(mark([R, R, R, V, V, B], [R, V, B, R, R, R])).toEqual({ exact: 1, colour: 4 });
  });
});

describe('mark — doublons, cas limites supplémentaires', () => {
  it('une couleur jouée deux fois ne rapporte que ce que le code contient', () => {
    expect(mark([R, V, B, J], [R, R, V, V])).toEqual({ exact: 1, colour: 1 });
  });

  it('saturation par le code : un seul indice pour quatre R proposés', () => {
    expect(mark([R, V, V, V], [R, R, R, R])).toEqual({ exact: 1, colour: 0 });
  });

  it('saturation par la proposition : symétrique du cas précédent', () => {
    expect(mark([R, R, R, R], [R, V, V, V])).toEqual({ exact: 1, colour: 0 });
  });

  it('doublon décalé d’un cran : aucun bien placé, deux mal placés', () => {
    expect(mark([R, R, V, B], [B, R, R, V])).toEqual({ exact: 1, colour: 3 });
  });

  it('3 colonnes monochromes contre bichrome', () => {
    expect(mark([R, R, R], [R, R, V])).toEqual({ exact: 2, colour: 0 });
    expect(mark([R, R, V], [R, R, R])).toEqual({ exact: 2, colour: 0 });
  });

  it('6 colonnes, trois paires permutées entre elles', () => {
    expect(mark([R, R, V, V, B, B], [V, V, B, B, R, R])).toEqual({ exact: 0, colour: 6 });
  });

  it('R51 : une proposition identique au code rend exactement (longueur, 0)', () => {
    for (const code of [[R], [R, R], [R, V, B], [J, J, R, V, B, B]]) {
      expect(mark(code, code)).toEqual({ exact: code.length, colour: 0 });
    }
  });

  it('R52 : exact === colonnes implique proposition égale au code', () => {
    // Aucune paire différente ne peut atteindre `exact === longueur` : le seul
    // moyen d'avoir toutes les colonnes bien placées est d'être le code.
    const codes = [
      [R, V, B],
      [R, R, B],
      [V, V, V],
    ];
    for (const code of codes) {
      for (const guess of codes) {
        expect(isCracked(mark(code, guess), code.length)).toBe(
          code.join() === guess.join(),
        );
      }
    }
  });

  it('R34 : les indices non attribués complètent la longueur', () => {
    const result = mark([R, R, V, B], [R, V, R, J]);
    expect(blanks(result, 4)).toBe(1);
    expect(result.exact + result.colour + blanks(result, 4)).toBe(4);
  });
});

describe('mark — pureté et robustesse (R28, R29, P7)', () => {
  it('R29 : ne modifie ni le code ni la proposition', () => {
    const code = [R, R, V, B];
    const guess = [R, V, R, J];
    mark(code, guess);
    expect(code).toEqual([R, R, V, B]);
    expect(guess).toEqual([R, V, R, J]);
  });

  it('P7 : deux appels identiques rendent le même résultat', () => {
    expect(mark([R, R, V, B], [R, V, R, J])).toEqual(mark([R, R, V, B], [R, V, R, J]));
  });

  it('refuse deux longueurs différentes : appel fautif, pas coup illégal', () => {
    expect(() => mark([R, V], [R, V, B])).toThrow(RangeError);
  });

  it('refuse une couleur qui n’est pas un index entier positif (R4)', () => {
    expect(() => mark([R, V], [R, -1])).toThrow(RangeError);
    expect(() => mark([R, V], [R, 1.5])).toThrow(RangeError);
    expect(() => mark([R, V], [R, Number.NaN])).toThrow(RangeError);
  });

  it('refuse un tableau troué : un code est toujours plein (R8)', () => {
    const holed = [R, V];
    // eslint-disable-next-line @typescript-eslint/no-array-delete
    delete holed[1];
    expect(() => mark([R, V], holed)).toThrow(RangeError);
  });
});

/* ------------------------------------------------------------------ */
/* Fuzz : 20 000 paires, propriétés P1 à P8                            */
/* ------------------------------------------------------------------ */

const COLONNES = [3, 4, 5, 6];
const COULEURS = [4, 5, 6, 7, 8];
const PAIRS = 20_000;

/** Somme des couleurs communes, calculée autrement que dans `mark`. */
function commonColours(code: readonly number[], guess: readonly number[]): number {
  const tally = new Map<number, number>();
  for (const colour of code) tally.set(colour, (tally.get(colour) ?? 0) + 1);
  let total = 0;
  const left = new Map(tally);
  for (const colour of guess) {
    const stock = left.get(colour) ?? 0;
    if (stock > 0) {
      left.set(colour, stock - 1);
      total += 1;
    }
  }
  return total;
}

function shuffled(values: readonly number[], rng: { nextInt(max: number): number }): number[] {
  const out = [...values];
  for (let index = out.length - 1; index > 0; index -= 1) {
    const pick = rng.nextInt(index + 1);
    const here = out[index];
    const there = out[pick];
    if (here === undefined || there === undefined) throw new Error('mélange hors bornes');
    out[index] = there;
    out[pick] = here;
  }
  return out;
}

describe(`mark — fuzz sur ${String(PAIRS)} paires aléatoires`, () => {
  it('P1, P2, P3, P6, P8 : invariants du marquage', () => {
    const rng = createSeededRng(20_260_814);
    for (let round = 0; round < PAIRS; round += 1) {
      const colonnes = COLONNES[rng.nextInt(COLONNES.length)] ?? 4;
      const couleurs = COULEURS[rng.nextInt(COULEURS.length)] ?? 6;
      const code = Array.from({ length: colonnes }, () => rng.nextInt(couleurs));
      const guess = Array.from({ length: colonnes }, () => rng.nextInt(couleurs));
      const result = mark(code, guess);

      // P1 : les deux nombres restent dans les bornes de la longueur.
      if (result.exact < 0 || result.exact > colonnes) throw new Error('P1 exact hors bornes');
      if (result.colour < 0 || result.colour > colonnes) throw new Error('P1 colour hors bornes');
      // P2 : l'invariant central.
      if (result.exact + result.colour > colonnes) {
        throw new Error(`P2 violé : ${JSON.stringify({ code, guess, result })}`);
      }
      // Le total des couleurs communes, recalculé indépendamment (R27).
      const total = commonColours(code, guess);
      if (result.exact + result.colour !== total) {
        throw new Error(`R27 violé : ${JSON.stringify({ code, guess, result, total })}`);
      }
      // P3 : symétrie.
      const mirror = mark(guess, code);
      if (mirror.exact !== result.exact || mirror.colour !== result.colour) {
        throw new Error(`P3 violé : ${JSON.stringify({ code, guess })}`);
      }
      // P6 : exact === colonnes ⟺ égalité, et alors colour vaut 0.
      const equal = code.every((colour, index) => colour === guess[index]);
      if ((result.exact === colonnes) !== equal) throw new Error('P6 violé');
      if (equal && result.colour !== 0) throw new Error('P6 : colour non nul sur l’identité');
      // P8 : total plein ⟺ la proposition est une permutation du code.
      const permutation = commonColours(code, guess) === colonnes;
      if ((result.exact + result.colour === colonnes) !== permutation) {
        throw new Error('P8 violé');
      }
      // R51 : marquer le code contre lui-même rend (longueur, 0).
      const self = mark(code, code);
      if (self.exact !== colonnes || self.colour !== 0) throw new Error('R51 violé');
    }
    expect(true).toBe(true);
  });

  it('P4, P5 : effet des permutations sur les deux nombres', () => {
    const rng = createSeededRng(4_242);
    for (let round = 0; round < 4_000; round += 1) {
      const colonnes = COLONNES[rng.nextInt(COLONNES.length)] ?? 4;
      const couleurs = COULEURS[rng.nextInt(COULEURS.length)] ?? 6;
      const code = Array.from({ length: colonnes }, () => rng.nextInt(couleurs));
      const guess = Array.from({ length: colonnes }, () => rng.nextInt(couleurs));
      const base = mark(code, guess);

      // P4 : une même permutation appliquée aux deux tableaux ne change rien.
      const order = shuffled(
        Array.from({ length: colonnes }, (_, index) => index),
        rng,
      );
      const movedCode = order.map((index) => code[index] ?? 0);
      const movedGuess = order.map((index) => guess[index] ?? 0);
      const moved = mark(movedCode, movedGuess);
      if (moved.exact !== base.exact || moved.colour !== base.colour) {
        throw new Error('P4 violé');
      }

      // P5 : permuter la seule proposition laisse le total inchangé.
      const scrambled = shuffled(guess, rng);
      const other = mark(code, scrambled);
      if (other.exact + other.colour !== base.exact + base.colour) {
        throw new Error('P5 violé');
      }
    }
    expect(true).toBe(true);
  });
});
