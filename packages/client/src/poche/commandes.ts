/**
 * Ce que la table sait demander, sans savoir à qui.
 *
 * En ligne, c'est le serveur qui répond ; sur un seul téléphone, c'est le
 * moteur, dans la page. La table, elle, est la même.
 */

import { claimRound, guess, leaveTable, ready, rematch, resign, submitCode } from '../lib/actions.js';

export interface Commandes {
  /** Rendent `false` quand c'est refusé : le billet revient au joueur. */
  proposer: (code: number[]) => Promise<boolean>;
  sceller: (code: number[]) => Promise<boolean>;
  enchainer: () => void;
  rejouer: () => void;
  abandonner: () => void;
  quitter: () => void;
  reclamer: () => void;
}

export const EN_LIGNE: Commandes = {
  proposer: async (code) => (await guess(code)) !== undefined,
  sceller: async (code) => (await submitCode(code)) !== undefined,
  enchainer: () => void ready(),
  rejouer: () => void rematch(),
  abandonner: () => void resign(),
  quitter: () => void leaveTable(),
  reclamer: () => void claimRound(),
};
