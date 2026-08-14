/**
 * Générateurs d'aléa.
 *
 * Le moteur n'en fabrique aucun de lui-même : il reçoit un `Rng` (R143). Ces
 * implémentations sont fournies pour le serveur, le robot et les tests. Leur
 * seule qualité requise est d'être rejouables : à graine égale, la même partie
 * se rejoue bit à bit (R144).
 */

import type { Rng } from './types.js';

/**
 * Générateur à graine (mulberry32).
 *
 * Volontairement trivial et sans dépendance. Il ne sert jamais à protéger un
 * secret : les codes sont composés par les joueurs, jamais tirés par le moteur
 * (R145). Un serveur qui voudrait des codes de robot imprévisibles branchera
 * son propre `Rng` cryptographique — l'interface tient en une méthode.
 */
export function createSeededRng(seed: number): Rng {
  let state = seed >>> 0;
  return {
    nextInt(maxExclusive: number): number {
      if (!Number.isInteger(maxExclusive) || maxExclusive <= 0) {
        throw new RangeError(`Borne invalide : ${String(maxExclusive)}`);
      }
      state = (state + 0x6d2b79f5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      const unit = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      return Math.floor(unit * maxExclusive);
    },
  };
}
