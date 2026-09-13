/**
 * La transition en deux moitiés.
 *
 * Le plan attendait `<TransitionArcade>` autour de `<App />` et un marqueur
 * `data-transition-arcade` dans l'arbre ; le paquet, qui fait autorité sur les
 * noms, expose `<Rideau sens />` posé à côté de l'application et marqué
 * `data-testid="arcade-rideau"`. On teste donc le composant du jeu qui décide
 * du sens, sans monter `App` — le monter ouvrirait une socket pour vérifier
 * une animation.
 */

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Rideaux } from './Rideaux.js';

/** Le lien du paquet, réduit à ce qui compte ici : sa classe et sa cible. */
function LienFactice() {
  return (
    <a className="arcade-lien" href="#TBP-004">
      <span className="arcade-lien-mot">ARCADE</span>
    </a>
  );
}

describe('Rideaux — l’arrivée et le départ', () => {
  it('ouvre le rideau à l’arrivée', () => {
    render(<Rideaux />);
    expect(screen.getByTestId('arcade-rideau')).toHaveClass('arcade-rideau--ouverture');
  });

  it('le ferme quand on part par le lien de l’arcade', () => {
    render(
      <>
        <LienFactice />
        <Rideaux />
      </>,
    );

    fireEvent.click(screen.getByText('ARCADE'));
    expect(screen.getByTestId('arcade-rideau')).toHaveClass('arcade-rideau--fermeture');
  });

  it('ne le ferme pas sur un Ctrl+clic, qui ouvre un autre onglet et laisse le jeu allumé', () => {
    render(
      <>
        <LienFactice />
        <Rideaux />
      </>,
    );

    fireEvent.click(screen.getByText('ARCADE'), { ctrlKey: true });
    expect(screen.getByTestId('arcade-rideau')).toHaveClass('arcade-rideau--ouverture');
  });
});
