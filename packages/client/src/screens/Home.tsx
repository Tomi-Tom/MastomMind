/**
 * Accueil : le hall de la gare de l'Est (voir `train/Hall.tsx`).
 *
 * Aucun réglage ne se prend ici. Les six réglages vivent au salon, une fois la
 * table ouverte : c'est là que les deux joueurs peuvent les lire avant de
 * commencer.
 *
 * L'écran doit surtout apprendre la règle qui compte : les indices disent
 * *combien*, jamais *où*. L'affiche « Avis aux voyageurs » l'écrit, et le
 * montre.
 */

import type { JSX } from 'react';

import { useTelephone } from '../lib/telephone.js';
import { HallPoche } from '../poche/HallPoche.js';
import { useTrain } from '../train/geometrie.js';
import { Hall } from '../train/Hall.js';

export function Home({ initialCode }: { initialCode: string }): JSX.Element {
  const train = useTrain();
  const telephone = useTelephone();
  if (telephone) return <HallPoche initialCode={initialCode} />;
  return <Hall initialCode={initialCode} compact={!train} />;
}
