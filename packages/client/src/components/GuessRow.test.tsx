/**
 * Premier test de rendu du client : l'indice n'est jamais aligné sur une
 * colonne (R33). L'audit signalait la propriété comme non prouvée, pas comme
 * fausse — c'est le test qui manquait.
 *
 * Le plan interrogeait `getByRole('img')` comme s'il n'y en avait qu'un : les
 * pions de `ColourChip` portent eux aussi `role="img"` (libellés « Colonne n,
 * … »), et le compteur de `Marks` répète le chiffre du rang. On distingue donc
 * le marquage par son libellé — le seul `img` qui ne nomme pas de colonne —
 * et le rang par le fait qu'il est le seul « 1 » hors décoration `aria-hidden`.
 */

import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { Attempt } from '@mastommind/engine';

import { GuessRow } from './GuessRow.js';

const ATTEMPT: Attempt = {
  guess: [0, 1, 2, 3],
  mark: { exact: 2, colour: 1 },
};

/** Le rang est le seul texte « 1 » qui ne soit pas de la décoration. */
const HORS_DECORATION = '[aria-hidden="true"] *';

function rendre() {
  render(
    <ul>
      <GuessRow attempt={ATTEMPT} index={0} colonnes={4} />
    </ul>,
  );
  const ligne = screen.getByRole('listitem');
  const images = within(ligne).getAllByRole('img');
  const pions = images.filter((image) => image.getAttribute('aria-label')?.startsWith('Colonne'));
  const marquages = images.filter((image) => !pions.includes(image));
  // Un seul bloc de marquage par ligne : c'est la première chose à prouver.
  expect(marquages).toHaveLength(1);
  const marquage = marquages[0] as HTMLElement;
  return { ligne, pions, marquage };
}

describe('GuessRow — le verdict (R32, R33, R34)', () => {
  it('rend une ligne dont le bloc de marquage est un frère de la proposition, jamais posé sur elle', () => {
    const { ligne, pions, marquage } = rendre();
    // 4 pions de la proposition, chacun nommé par sa colonne ; le bloc de
    // marquage ne nomme aucune colonne : aucune imbrication qui permettrait de
    // lire une position à partir de l'indice.
    expect(pions).toHaveLength(4);
    expect(ligne).toContainElement(marquage);
    expect(marquage.getAttribute('aria-label')).not.toMatch(/Colonne/);
    for (const pion of pions) {
      expect(marquage).not.toContainElement(pion);
      expect(pion).not.toContainElement(marquage);
    }
  });

  it('dit "combien" dans la phrase du lecteur d’écran, jamais "où" (D22, R32-R34)', () => {
    const { marquage } = rendre();
    const sentence = marquage.getAttribute('aria-label') ?? '';
    expect(sentence).toBe('2 bien placés, 1 mal placé — sans savoir où');
    expect(sentence).not.toMatch(/colonne/i);
  });

  it('pose le marquage avant la proposition : c’est lui qu’on relit', () => {
    const { ligne, pions, marquage } = rendre();
    const position = (element: Element) => {
      // `compareDocumentPosition` répond en masque de bits ; 4 = « suit ».
      return (ligne.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_CONTAINED_BY) !== 0;
    };
    expect(position(marquage)).toBe(true);

    const premierPion = pions[0] as HTMLElement;
    // 2 = « précède » : le marquage vient avant le premier pion dans le DOM,
    // donc à gauche de la proposition à l'écran.
    expect(marquage.compareDocumentPosition(premierPion) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
  });

  it('affiche le rang à partir de 1, alors que le moteur indexe à partir de 0 (R12)', () => {
    rendre();
    expect(screen.getByText('1', { ignore: HORS_DECORATION })).toBeInTheDocument();
    expect(screen.queryByText('0', { ignore: HORS_DECORATION })).not.toBeInTheDocument();
  });
});
