/**
 * Le salon, replié.
 *
 * Six réglages en toutes lettres, pour un invité qui n'a le droit d'en changer
 * aucun, repoussaient « Donner le départ » sous le pli. Hors de la scène du
 * Train, ils tiennent en une ligne, qui ouvre leur feuille : l'hôte y règle,
 * l'invité y lit à quoi il va jouer.
 */

import { fireEvent, render, screen } from '@testing-library/react';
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

  it('résume les réglages en une ligne, que l’hôte ouvre pour régler', () => {
    useStore.setState({ playerId: 'p1' });
    render(<Lobby room={ROOM} />);

    const carte = screen.getByRole('button', { name: /4 fiches, 6 couleurs, 10 essais.*Régler/ });
    expect(screen.queryByText('Mode de jeu')).not.toBeInTheDocument();
    fireEvent.click(carte);
    expect(screen.getByRole('radiogroup', { name: 'Mode de jeu' })).toBeInTheDocument();
    expect(screen.getByRole('checkbox')).toBeEnabled();
  });

  it('les laisse lire à l’invité, sans les lui laisser changer', () => {
    useStore.setState({ playerId: 'p2' });
    render(<Lobby room={ROOM} />);

    fireEvent.click(screen.getByRole('button', { name: /4 fiches.*Lire/ }));
    expect(screen.getByRole('radiogroup', { name: 'Mode de jeu' })).toBeInTheDocument();
    expect(screen.getByText(/Réglée par l’hôte/)).toBeInTheDocument();
    for (const radio of screen.getAllByRole('radio')) expect(radio).toBeDisabled();
    expect(screen.getByRole('checkbox')).toBeDisabled();
  });
});
