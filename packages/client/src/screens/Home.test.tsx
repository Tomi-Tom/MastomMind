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

import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { Home } from './Home.js';

const FENETRE = { w: window.innerWidth, h: window.innerHeight };

function fenetre(w: number, h: number): void {
  window.innerWidth = w;
  window.innerHeight = h;
  window.dispatchEvent(new Event('resize'));
}

afterEach(() => fenetre(FENETRE.w, FENETRE.h));

describe('Home — le cadre commun, sur grand écran', () => {
  beforeEach(() => fenetre(1440, 900));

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
    expect(screen.getByRole('img', { name: 'Code tapé : KBRT' })).toBeInTheDocument();
  });
});

/** La même gare tenue dans la main : rien ne se perd, le son et la règle s'ouvrent. */
describe('Home — sur une petite fenêtre', () => {
  beforeEach(() => fenetre(390, 664));

  it('garde le lien, le son et la règle', () => {
    render(<Home initialCode="" />);
    expect(screen.getByRole('link', { name: /arcade/i })).toHaveAttribute('href', expect.stringContaining('TBP-004'));
    fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
    expect(screen.getByRole('button', { name: /son/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Règle' }));
    expect(screen.getByRole('img', { name: /2 bien placés, 1 mal placé/ })).toBeInTheDocument();
  });

  it('n’a qu’un seul départ choisi à la fois', () => {
    render(<Home initialCode="" />);
    fireEvent.click(screen.getByRole('radio', { name: /robot/i }));
    expect(screen.getAllByRole('radio', { checked: true })).toHaveLength(1);
  });

  it('reçoit le code de l’invitation', () => {
    render(<Home initialCode="kbrt" />);
    expect(screen.getByLabelText('Code de la table')).toHaveValue('KBRT');
  });
});
