/** Une ligne de palettes qui prend la largeur de l'écran, quel que soit son texte. */

import type { CSSProperties, JSX } from 'react';

import { Palettes } from '../train/Palettes.js';

export function Enseigne({
  texte,
  max,
  delai = 0,
  pas = 30,
  label,
}: {
  texte: string;
  /** Largeur maximale d'une palette, en pixels. */
  max: number;
  delai?: number;
  pas?: number;
  label?: string;
}): JSX.Element {
  const n = Math.max(1, [...texte].length);
  return (
    <Palettes
      // Le nombre de cases change avec le texte : on repart d'un tableau neuf.
      key={n}
      texte={texte}
      className={max <= 30 ? 'pk-enseigne pk-enseigne--fine' : 'pk-enseigne'}
      delai={delai}
      pas={pas}
      style={{ '--lettres': n, '--max': `${String(max)}px` } as CSSProperties}
      {...(label === undefined ? {} : { label })}
    />
  );
}
