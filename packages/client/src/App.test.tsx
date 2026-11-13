/**
 * La bande d'annonce pousse, elle ne recouvre pas.
 *
 * La tâche 3 avait mesuré 9 203 px² de recouvrement entre le bandeau et le
 * tableau des scores, et l'avait corrigé en descendant le bandeau d'un nombre
 * de pixels — une valeur juste tant que rien au-dessus ne change de taille.
 * La structure la remplace : l'écran est une grille en deux rangées, la bande
 * occupe la première, le jeu la seconde. Zéro recouvrement par construction, à
 * toute largeur et quelle que soit la hauteur du bandeau.
 *
 * On teste la coque plutôt qu'un pixel : c'est elle qui porte la promesse.
 */

import { VOLUME_DEFAUT } from '@tombp/arcade';
import { render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { App } from './App.js';
import * as moteur from './audio/moteur.js';

// Le moteur est espionné, pas remplacé : ce qu'on vérifie, c'est que la coque
// l'appelle — ce qu'il fait ensuite sous jsdom (rien, faute d'`AudioContext`)
// est déjà le sujet de `audio/moteur.test.ts`.
vi.mock('./audio/moteur.js', async (importer) => {
  const reel = await importer<typeof import('./audio/moteur.js')>();
  return {
    ...reel,
    auPremierGeste: vi.fn(reel.auPremierGeste),
    synchroniserVolume: vi.fn(reel.synchroniserVolume),
  };
});

describe('App — la coque', () => {
  it('met la bande d’annonce et l’écran dans le même flux, pas l’une par-dessus l’autre', () => {
    const { container } = render(<App />);

    const coque = container.querySelector('[data-app-shell]');
    expect(coque).not.toBeNull();
    expect(coque).toHaveClass('grid');
    expect(coque?.className).not.toMatch(/\bfixed\b/);

    // Deux rangées, dans cet ordre : la bande, puis l'écran.
    expect(coque?.children).toHaveLength(3);
    const bande = coque?.children[0];
    expect(bande?.className).not.toMatch(/\bfixed\b/);
  });
});

/**
 * Le son du jeu est branché par la coque, une fois, et pas par chaque écran.
 *
 * Deux gestes seulement, et ils vivent ici parce qu'ils portent sur toute
 * l'application : ouvrir le contexte au premier geste du joueur (un navigateur
 * refuse de le faire avant, et Chrome écrit un avertissement par note
 * programmée tant qu'on insiste), et suivre le réglage de son partagé par les
 * onze jeux. Les accrocher à `Duel` les perdrait au retour au salon.
 */
describe('App — le branchement du son', () => {
  // Le premier `describe` du fichier monte déjà l'application : sans remise à
  // zéro, les compteurs qu'on lit ici seraient ceux de deux montages.
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('ouvre le moteur au premier geste et le cale sur le volume partagé', () => {
    render(<App />);

    expect(moteur.auPremierGeste).toHaveBeenCalledOnce();
    // `VOLUME_DEFAUT` du paquet commun, rien de coupé : c'est ce que voit un
    // joueur qui n'a jamais touché au bouton de son.
    expect(moteur.synchroniserVolume).toHaveBeenCalledWith(VOLUME_DEFAUT, false);
  });
});

describe('App — les annonces s’effacent même quand des coups arrivent (audit P2-4)', () => {
  it('retire une annonce au bout de 2,4 s malgré cinq nouvelles annonces', async () => {
    const { act } = await import('@testing-library/react');
    const { useStore } = await import('./lib/store.js');
    vi.useFakeTimers();
    try {
      render(<App />);
      act(() => {
        useStore.setState({
          announcements: [{ id: 999_001, text: 'Margot a scellé son code', detail: null, seat: 1, tone: 'neutral' }],
        });
      });
      // Cinq coups arrivent, chacun avec son annonce : la liste se redessine.
      for (let i = 0; i < 5; i += 1) {
        act(() => {
          vi.advanceTimersByTime(500);
          useStore.setState((state) => ({
            announcements: [
              ...state.announcements,
              { id: 999_100 + i, text: `Coup ${String(i)}`, detail: null, seat: 0, tone: 'neutral' },
            ],
          }));
        });
      }
      const ids = useStore.getState().announcements.map((a) => a.id);
      expect(ids).not.toContain(999_001);
    } finally {
      vi.useRealTimers();
    }
  });
});
