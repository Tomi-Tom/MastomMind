/**
 * La palette « salle d'écoute, 1974 », mesurée aux deux fonds.
 *
 * Le rapport d'audit annonçait un défaut : « l'ambre sur l'acier passe,
 * l'ambre sur la bakélite ne passe pas […] un test l'exigera ». Le test
 * l'exige, et il **dément la prédiction** : l'ambre `#ffb545` sur la bakélite
 * `#2a2119` vaut 8,98, très au-dessus des 4,5 de WCAG AA. La contrainte que le
 * plan en tirait — ne jamais poser l'ambre en texte sur la bakélite — n'a donc
 * pas lieu d'être, et rien dans `styles.css` ne la porte.
 *
 * Ce que la mesure a vraiment trouvé, en revanche : les trois encres et le
 * rouge d'alerte hérités de la nuit bleue ne passaient pas sur la bakélite
 * (`--ink-lo` à 3,70, `--danger` à 4,03). Ils deviennent des gris de chrome et
 * un rouge plus clair, et ce fichier tient la promesse dans les deux sens :
 * **chaque couleur qui porte du texte passe sur les deux fonds.**
 */

import { describe, expect, it } from 'vitest';

import { ratioContraste } from './contraste.js';

/** Les deux fonds de la salle d'écoute : l'acier du châssis, la bakélite des commandes. */
const FONDS = { acier: '#12151a', bakelite: '#2a2119' } as const;

/** Tout ce qui a le droit de porter du texte, tel que `styles.css` le déclare. */
const ENCRES = {
  'chrome clair (--ink-hi)': '#e8edf2',
  'chrome (--ink-mid)': '#aab3bd',
  'chrome sourd (--ink-lo)': '#8d96a1',
  'phosphore (--neon)': '#7dff9c',
  'chrome vif (--signal)': '#cfd6dd',
  'ambre (--warn)': '#ffb545',
  'alerte (--danger)': '#ef6a6e',
} as const;

describe('contraste de la palette « salle d’écoute » (WCAG AA, texte normal ≥ 4.5)', () => {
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
    expect(ratioContraste(FONDS.acier, '#ffb545')).toBeCloseTo(
      ratioContraste('#ffb545', FONDS.acier),
      10,
    );
    expect(ratioContraste('#cfd6dd', '#cfd6dd')).toBeCloseTo(1, 10);
  });
});
