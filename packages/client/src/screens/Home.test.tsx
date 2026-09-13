/**
 * L'accueil et le cadre commun `@tombp/arcade`.
 *
 * Le lien de retour ne vise plus le hub en général mais **la cartouche du
 * jeu** : `arcade.tombp.fr/#TBP-004` rouvre le rack sur MastomMind, sans
 * attract ni cérémonie. C'est tout ce qui sépare une collection de onze
 * culs-de-sac.
 *
 * Le son suit la même logique : un seul réglage pour les onze jeux, sous la
 * clé `tombp.volume`, et un bouton qu'on retrouve à la même place partout.
 */

import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Home } from './Home.js';

describe('Home — le cadre commun', () => {
  it('pointe vers la cartouche TBP-004, pas vers un accueil générique', () => {
    render(<Home initialCode="" />);
    const lien = screen.getByRole('link', { name: /arcade/i });
    expect(lien).toHaveAttribute('href', expect.stringContaining('TBP-004'));
  });

  it('affiche le bouton de son partagé sur l’accueil', () => {
    render(<Home initialCode="" />);
    expect(screen.getByRole('button', { name: /son/i })).toBeInTheDocument();
  });
});
