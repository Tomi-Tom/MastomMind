/**
 * Les polices, vérifiées dans la feuille plutôt qu'à l'œil.
 *
 * Deux choses à tenir, et aucune n'est visible depuis un rendu : que les trois
 * familles du Train de nuit soient bien importées, et que l'ancienne
 * identité ait vraiment disparu — une police oubliée ne se voit pas, elle se
 * télécharge.
 *
 * Le sous-ensemble latin est le second enjeu : `@fontsource` sert un fichier
 * par plage Unicode, et importer la feuille complète embarque le cyrillique et
 * le vietnamien pour un jeu francophone.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

// Sous jsdom, `import.meta.url` n'est pas un chemin de fichier : Vitest lance
// depuis la racine du paquet, et c'est de là qu'on lit la feuille.
const CSS = readFileSync(join(process.cwd(), 'src/styles.css'), 'utf8');

describe('polices — sous-ensemble latin seulement (poids de page)', () => {
  it('importe Antonio, Encode Sans Semi Condensed et Courier Prime (le Train de nuit)', () => {
    expect(CSS).toMatch(/@fontsource\/antonio/);
    expect(CSS).toMatch(/@fontsource\/encode-sans-semi-condensed/);
    expect(CSS).toMatch(/@fontsource\/courier-prime/);
  });

  it('ne charge plus les polices des identités précédentes', () => {
    expect(CSS).not.toMatch(/jetbrains-mono/);
    expect(CSS).not.toMatch(/fontsource-variable\/outfit/);
    expect(CSS).not.toMatch(/@fontsource\/space-mono/);
    expect(CSS).not.toMatch(/@fontsource\/inter-tight/);
    expect(CSS).not.toMatch(/@fontsource\/oswald/);
  });

  it('n’importe que des feuilles latines', () => {
    const imports = [...CSS.matchAll(/@import '(@fontsource[^']+)'/g)].map((m) => m[1] ?? '');
    expect(imports.length).toBeGreaterThan(0);
    for (const chemin of imports) {
      expect(chemin).toMatch(/latin/);
    }
  });
});
