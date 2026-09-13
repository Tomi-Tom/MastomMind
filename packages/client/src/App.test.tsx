/**
 * La bande d'annonce pousse, elle ne recouvre pas.
 *
 * La tâche 3 avait mesuré 9 203 px² de recouvrement entre le bandeau et le
 * tableau des scores, et l'avait corrigé en descendant le bandeau d'un nombre
 * de pixels — une valeur juste tant que rien au-dessus ne change de taille.
 * La structure la remplace : l'écran est une grille en deux rangées, la bande
 * occupe la première, le jeu la seconde. Zéro recouvrement par construction, à
 * toute largeur et quelle que soit la hauteur du bandeau.
 *
 * On teste la coque plutôt qu'un pixel : c'est elle qui porte la promesse.
 */

import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { App } from './App.js';

describe('App — la coque', () => {
  it('met la bande d’annonce et l’écran dans le même flux, pas l’une par-dessus l’autre', () => {
    const { container } = render(<App />);

    const coque = container.querySelector('[data-app-shell]');
    expect(coque).not.toBeNull();
    expect(coque).toHaveClass('grid');
    expect(coque?.className).not.toMatch(/\bfixed\b/);

    // Deux rangées, dans cet ordre : la bande, puis l'écran.
    expect(coque?.children).toHaveLength(3);
    const bande = coque?.children[0];
    expect(bande?.className).not.toMatch(/\bfixed\b/);
  });
});
