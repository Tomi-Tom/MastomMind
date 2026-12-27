/**
 * Accueil : le hall de la gare de l'Est.
 *
 * Aucun réglage ne se prend ici. Les six réglages vivent au salon, une fois la
 * table ouverte : c'est là que les deux joueurs peuvent les lire avant de
 * commencer.
 *
 * Deux dispositions, partout dans le jeu : la scène du Train quand la fenêtre
 * la porte (`train/`), et sinon la même gare tenue dans la main (`poche/`),
 * du petit téléphone à la tablette debout.
 */

import type { JSX } from 'react';

import { HallPoche } from '../poche/HallPoche.js';
import { useTrain } from '../train/geometrie.js';
import { Hall } from '../train/Hall.js';

export function Home({ initialCode }: { initialCode: string }): JSX.Element {
  return useTrain() ? <Hall initialCode={initialCode} /> : <HallPoche initialCode={initialCode} />;
}
