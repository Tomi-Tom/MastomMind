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

  /**
   * Un filet, pas un TDD : il doit passer avant comme après le changement de
   * gabarit. La vignette pédagogique est ce que l'audit protège
   * explicitement (« ce qu'il ne faut PAS casser », point 5) — elle enseigne
   * la seule règle qui compte, et le dos de boîte n'a pas le droit de
   * l'emporter avec le reste.
   *
   * Le plan interrogeait `getByText(/combien/)` : depuis que le pitch vient du
   * catalogue, « combien » y apparaît deux fois et la requête trouve trois
   * éléments. On vise donc les deux mots en gras de la vignette, qui
   * n'appartiennent qu'à elle.
   */
  it('conserve la vignette pédagogique « combien, jamais où » dans le nouveau gabarit', () => {
    render(<Home initialCode="" />);
    expect(screen.getByText('combien', { selector: 'strong' })).toBeInTheDocument();
    expect(screen.getByText('où', { selector: 'strong' })).toBeInTheDocument();
    expect(screen.getByText('●● 2')).toBeInTheDocument();
  });
});
