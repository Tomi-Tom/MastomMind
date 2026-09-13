/**
 * Le salon, replié.
 *
 * Le grief de l'audit : à 1280×800, « Lancer le match » était 173 px sous le
 * pli, derrière trois sections de réglages que l'invité ne peut pas toucher.
 * La tâche 5 avait ancré le bouton en bas ; celle-ci s'attaque à la cause —
 * six réglages en toutes lettres pour quelqu'un qui n'a le droit d'en changer
 * aucun. Ils se replient donc derrière un `<details>` pour l'invité, et
 * restent ouverts pour l'hôte, qui, lui, vient exactement pour ça.
 *
 * Repliés, pas cachés : l'invité doit pouvoir lire à quoi il joue avant de
 * commencer — c'est ce que dit l'en-tête du fichier `Lobby.tsx`.
 *
 * Le plan proposait `toBeVisible()`. Il ne peut pas marcher ici : le panneau
 * du salon entre en scène sous `motion` avec `opacity: 0`, et jsdom ne joue
 * aucune animation — tout le contenu du salon est donc « invisible » pour
 * jest-dom, replié ou non. On interroge l'état du `<details>` lui-même, qui
 * est de toute façon ce que la tâche change.
 */

import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';

import type { PlayerInfo, RoomOptions, RoomView } from '@mastommind/engine';

import { useStore } from '../lib/store.js';
import { Lobby } from './Lobby.js';

const OPTIONS: RoomOptions = {
  mode: 'simultane',
  manches: 3,
  colonnes: 4,
  couleurs: 6,
  essais: 10,
  doublons: false,
};

function joueur(id: string, seat: number, isHost: boolean): PlayerInfo {
  return { id, name: id === 'p1' ? 'Tom' : 'Léa', seat, isHost, connected: true, isBot: false, standIn: false, disconnectedUntil: null };
}

const ROOM: RoomView = {
  code: 'ABCD',
  status: 'lobby',
  options: OPTIONS,
  hostId: 'p1',
  minPlayers: 2,
  maxPlayers: 2,
  players: [joueur('p1', 0, true), joueur('p2', 1, false)],
  reconnectGraceMs: 30_000,
  deadlines: [null, null],
  deadlineDurationMs: null,
};

describe('Lobby — les réglages repliés', () => {
  beforeEach(() => {
    useStore.setState({ playerId: null });
  });

  it('laisse les réglages dépliés pour l’hôte, qui vient pour ça', () => {
    useStore.setState({ playerId: 'p1' });
    const { container } = render(<Lobby room={ROOM} />);

    const pli = container.querySelector('details');
    expect(pli).not.toBeNull();
    expect(pli?.open).toBe(true);
    expect(pli?.contains(screen.getByText('Mode de jeu'))).toBe(true);
  });

  it('les replie pour l’invité, sans les lui retirer', () => {
    useStore.setState({ playerId: 'p2' });
    const { container } = render(<Lobby room={ROOM} />);

    const pli = container.querySelector('details');
    expect(pli?.open).toBe(false);
    // Repliés, pas absents : les six réglages restent dans le document, et le
    // résumé du pli dit à l'invité qu'il peut aller les lire.
    expect(pli?.contains(screen.getByText('Mode de jeu'))).toBe(true);
    expect(screen.getByText(/réglés par l’hôte/)).toBeInTheDocument();
  });
});
