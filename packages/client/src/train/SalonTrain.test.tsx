/**
 * Le niveau du robot, sur la carte du wagon-restaurant (et dans le salon
 * tenu dans la main) : `PlayerInfo.botLevel` se lit, et l'hôte le change par
 * `room:bot-level`.
 */

import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { BOT_LEVELS, DEFAULT_OPTIONS, type PlayerInfo, type RoomView } from '@mastommind/engine';

import { BOT_LEVEL_CHOICES } from '../anim/tokens.js';
import { useStore } from '../lib/store.js';
import { Lobby } from '../screens/Lobby.js';
import { SalonTrain } from './SalonTrain.js';

const actions = vi.hoisted(() => ({ setBotLevel: vi.fn(), addBot: vi.fn() }));
vi.mock('../lib/actions.js', async (importOriginal) => {
  const original = await importOriginal<typeof import('../lib/actions.js')>();
  return { ...original, setBotLevel: actions.setBotLevel, addBot: actions.addBot };
});

const tom: PlayerInfo = {
  id: 'p1',
  name: 'Tom',
  seat: 0,
  connected: true,
  isHost: true,
  isBot: false,
  standIn: false,
  disconnectedUntil: null,
};
const robot: PlayerInfo = {
  id: 'bot',
  name: 'Caramel',
  seat: 1,
  connected: true,
  isHost: false,
  isBot: true,
  standIn: false,
  botLevel: 'redoutable',
  disconnectedUntil: null,
};

function salon(players: PlayerInfo[]): RoomView {
  return {
    code: 'ABCD',
    status: 'lobby',
    options: DEFAULT_OPTIONS,
    hostId: 'p1',
    minPlayers: 2,
    maxPlayers: 2,
    players,
    reconnectGraceMs: 30_000,
    deadlines: [null, null],
    deadlineDurationMs: null,
  };
}

beforeEach(() => {
  actions.setBotLevel.mockReset();
  actions.addBot.mockReset();
});

describe('les libellés des niveaux', () => {
  it('nomme les trois niveaux du moteur : Débutant, Joueur, Redoutable', () => {
    expect(BOT_LEVEL_CHOICES.map((choice) => choice.value)).toEqual([...BOT_LEVELS]);
    expect(BOT_LEVEL_CHOICES.map((choice) => choice.label)).toEqual(['Débutant', 'Joueur', 'Redoutable']);
  });
});

describe.each([
  ['la carte du wagon-restaurant', (room: RoomView) => render(<SalonTrain room={room} />)],
  ['le salon tenu dans la main', (room: RoomView) => render(<Lobby room={room} />)],
])('%s', (_nom, rendre) => {
  it('montre le niveau du robot et laisse l’hôte le changer', () => {
    useStore.setState({ playerId: 'p1' });
    rendre(salon([tom, robot]));
    const groupe = screen.getByRole('radiogroup', { name: /niveau du robot/i });
    const choix = within(groupe).getAllByRole('radio');
    expect(choix.map((c) => c.textContent)).toEqual(['Débutant', 'Joueur', 'Redoutable']);
    expect(within(groupe).getByRole('radio', { name: 'Redoutable' })).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(within(groupe).getByRole('radio', { name: 'Débutant' }));
    expect(actions.setBotLevel).toHaveBeenCalledWith('debutant', 1);
  });

  it('montre le niveau à l’invité, sans le lui laisser changer', () => {
    useStore.setState({ playerId: 'p2' });
    rendre(salon([robot, { ...tom, id: 'p2', isHost: false }]));
    const groupe = screen.getByRole('radiogroup', { name: /niveau du robot/i });
    for (const radio of within(groupe).getAllByRole('radio')) expect(radio).toBeDisabled();
  });
});
