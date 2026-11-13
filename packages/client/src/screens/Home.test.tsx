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
   * La vignette pédagogique est ce que l'audit protège explicitement (« ce
   * qu'il ne faut PAS casser », point 5) : elle enseigne la seule règle qui
   * compte. Dans le hall de gare, c'est l'affiche « Avis aux voyageurs » —
   * un code, un verdict (pions et deux nombres), et la phrase.
   */
  it('conserve la vignette pédagogique « combien, jamais où » sur l’affiche du hall', () => {
    render(<Home initialCode="" />);
    const avis = screen.getByRole('complementary', { name: /avis aux voyageurs/i });
    expect(avis).toHaveTextContent(/combien/);
    expect(screen.getByText('combien', { selector: 'strong' })).toBeInTheDocument();
    expect(screen.getByText('où', { selector: 'strong' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /2 bien placés, 1 mal placé/ })).toBeInTheDocument();
  });

  it('pose le code de l’invitation dans les palettes de la ligne « Rejoindre »', () => {
    render(<Home initialCode="kbrt" />);
    expect(screen.getByLabelText('Code de la table')).toHaveValue('KBRT');
    expect(screen.getByRole('img', { name: 'REJOINDRE KBRT' })).toBeInTheDocument();
  });
});
