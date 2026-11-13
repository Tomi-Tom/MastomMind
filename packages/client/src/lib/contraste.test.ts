/**
 * La palette du Train de nuit, mesurée aux deux fonds de la disposition
 * souple : le hall de gare (`--steel`, #1b222b) et la bakélite du jeu de
 * voyage (`--bakelite`, #3a2119).
 *
 * La promesse tient dans les deux sens : **chaque couleur qui porte du texte
 * passe WCAG AA sur les deux fonds.** L’alerte de la salle d’écoute
 * (#ef6a6e) n’avait plus que 4,93 sur la bakélite plus claire du Train : on la
 * relève à #ff7b6e, qui garde de la marge.
 *
 * Les deux assertions historiques (l'ambre sur l'ancienne bakélite, les
 * teintes que la refonte de la salle d'écoute avait remplacées) restent : ce
 * sont des mesures, pas des réglages.
 */

import { describe, expect, it } from 'vitest';

import { ratioContraste } from './contraste.js';

/** Les deux fonds du Train : le hall de gare, la bakélite du jeu de voyage. */
const FONDS = { hall: '#1b222b', bakelite: '#3a2119' } as const;

/** Tout ce qui a le droit de porter du texte, tel que `styles.css` le déclare. */
const ENCRES = {
  'lettre de palette (--ink-hi)': '#efe6cf',
  'lettre moyenne (--ink-mid)': '#cfc5ae',
  'lettre sourde (--ink-lo)': '#aaa18e',
  'soleil couchant (--neon)': '#f2a541',
  'plaque émaillée (--signal)': '#9fc6d0',
  'vert (--good)': '#9fd38a',
  'ambre (--warn)': '#ffb545',
  'alerte (--danger)': '#ff7b6e',
} as const;

describe('contraste de la palette du Train de nuit (WCAG AA, texte normal ≥ 4.5)', () => {
  for (const [nom, teinte] of Object.entries(ENCRES)) {
    for (const [fond, valeur] of Object.entries(FONDS)) {
      it(`${nom} sur ${fond} passe`, () => {
        expect(ratioContraste(teinte, valeur)).toBeGreaterThanOrEqual(4.5);
      });
    }
  }

  it('l’ambre sur la bakélite passe aussi — la prédiction de l’audit est fausse', () => {
    // 8,98. Gardé comme assertion chiffrée : si quelqu'un retouche l'ambre ou
    // la bakélite, c'est ici qu'il verra qu'il vient de rouvrir la question.
    expect(ratioContraste('#ffb545', '#2a2119')).toBeCloseTo(8.98, 1);
  });

  it('les teintes que la refonte remplace ne passaient pas sur la bakélite', () => {
    // La trace de ce qu'on corrige : l'ancien `--ink-lo` bleu et l'ancien
    // `--danger`. Sans ces deux lignes, personne ne saurait pourquoi ils ont
    // changé de valeur.
    expect(ratioContraste('#6a7aa3', '#2a2119')).toBeLessThan(4.5);
    expect(ratioContraste('#e5484d', '#2a2119')).toBeLessThan(4.5);
  });

  it('le ratio est symétrique et vaut 1 pour une couleur contre elle-même', () => {
    expect(ratioContraste(FONDS.hall, '#ffb545')).toBeCloseTo(
      ratioContraste('#ffb545', FONDS.hall),
      10,
    );
    expect(ratioContraste('#cfd6dd', '#cfd6dd')).toBeCloseTo(1, 10);
  });
});
