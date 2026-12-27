/**
 * Le verdict n'est jamais aligné sur une place (R33). L'audit signalait la
 * propriété comme non prouvée, pas comme fausse.
 *
 * Les fiches portent elles aussi `role="img"` (libellés « Place n, … ») : on
 * distingue le verdict par son libellé, le seul `img` qui ne nomme pas de place.
 */

import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { Attempt } from '@mastommind/engine';

import { PlateauPoche } from './PlateauPoche.js';

const ATTEMPT: Attempt = {
  guess: [0, 1, 2, 3],
  mark: { exact: 2, colour: 1 },
};

function rendre(attempts: Attempt[] = [ATTEMPT]) {
  render(
    <PlateauPoche
      label="Plateau de Tom"
      attempts={attempts}
      allowed={10}
      colonnes={4}
      latestIndex={null}
      casse={false}
      volet={{ titre: 'Code de Léa', code: null, note: 'Manche 1' }}
    />,
  );
  // Les rangées à venir sont du décor : seules les rangées jouées se lisent.
  const lignes = screen.getAllByRole('listitem');
  const ligne = lignes[0] as HTMLElement;
  const images = within(ligne).getAllByRole('img');
  const pions = images.filter((image) => image.getAttribute('aria-label')?.startsWith('Place'));
  const marquages = images.filter((image) => !pions.includes(image));
  // Un seul verdict par ligne : c'est la première chose à prouver.
  expect(marquages).toHaveLength(1);
  return { lignes, ligne, pions, marquage: marquages[0] as HTMLElement };
}

describe('PlateauPoche — le verdict (R32, R33, R34)', () => {
  it('rend le verdict à côté de la proposition, jamais posé sur elle', () => {
    const { ligne, pions, marquage } = rendre();
    expect(pions).toHaveLength(4);
    expect(ligne).toContainElement(marquage);
    expect(marquage.getAttribute('aria-label')).not.toMatch(/Place \d/);
    for (const pion of pions) {
      expect(marquage).not.toContainElement(pion);
      expect(pion).not.toContainElement(marquage);
    }
  });

  it('dit "combien" dans la phrase du lecteur d’écran, jamais "où" (D22, R32-R34)', () => {
    const { marquage } = rendre();
    expect(marquage.getAttribute('aria-label')).toBe('2 bien placés, 1 mal placé — sans savoir où');
  });

  it('pose le verdict après la proposition, sous ses deux titres', () => {
    const { pions, marquage } = rendre();
    const dernierPion = pions[pions.length - 1] as HTMLElement;
    expect(dernierPion.compareDocumentPosition(marquage) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect([...marquage.querySelectorAll('.compte b')].map((b) => b.textContent)).toEqual(['2', '1']);
  });

  it('numérote les essais à partir de 1, alors que le moteur indexe à partir de 0 (R12)', () => {
    const { lignes } = rendre([ATTEMPT, ATTEMPT]);
    expect(lignes.map((l) => l.querySelector('.pk-num')?.textContent)).toEqual(['1', '2']);
  });
});
