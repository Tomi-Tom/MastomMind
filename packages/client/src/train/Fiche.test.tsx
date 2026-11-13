/**
 * Le verdict d'une rangée du Train : chaque pion noir ou blanc, puis les deux
 * palettes chiffrées, prennent leur instant au tempo partagé du moteur
 * (`revealSchedule`). Le CSS ne calcule plus rien : il lit `--at`.
 */

import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { revealSchedule } from '@mastommind/engine';

import { Marques } from './Fiche.js';

function at(element: Element | null): string | undefined {
  return (element as HTMLElement | null)?.style.getPropertyValue('--at');
}

describe('Marques', () => {
  it('allume les pions aux instants du moteur, puis les chiffres à countAt', () => {
    const { container } = render(<Marques mark={{ exact: 2, colour: 1 }} colonnes={4} pose />);
    const s = revealSchedule(4);
    const pins = [...container.querySelectorAll('.pin')];
    expect(pins.map(at)).toEqual(s.marksAt.map((ms) => `${String(ms)}ms`));
    expect(at(container.querySelector('.compte'))).toBe(`${String(s.countAt)}ms`);
  });

  it('ne retarde rien sur une rangée déjà jouée', () => {
    const { container } = render(<Marques mark={{ exact: 2, colour: 1 }} colonnes={4} />);
    expect(at(container.querySelector('.compte'))).toBe('0ms');
  });
});
