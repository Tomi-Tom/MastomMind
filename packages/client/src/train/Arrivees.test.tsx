/**
 * La fin de match sur le gabarit commun.
 *
 * Deux choses à prouver, et elles tirent en sens opposés. D'un côté le
 * triptyque de la collection — REJOUER · ARCADE · PARTAGER, toujours dans cet
 * ordre — qui fait que la fin d'un jeu est la porte d'entrée du suivant. De
 * l'autre le bilan des deux codes, que l'audit protège explicitement
 * (« ce qu'il ne faut PAS casser », point 6) : c'est le seul moment où les
 * deux codes sont publics (R101), et ce qu'on en a fait est la moitié de
 * l'intérêt d'une revanche.
 *
 * La fin de **manche** n'est pas concernée : ce n'est pas une fin de partie,
 * son bouton « Manche suivante » reste ce qu'il est.
 */

import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { GameView, RoomOptions, RoomView } from '@mastommind/engine';

import { ArriveesPoche } from '../poche/ArriveesPoche.js';
import { EN_LIGNE } from '../poche/commandes.js';
import { Arrivees } from './Arrivees.js';

const OPTIONS: RoomOptions = {
  mode: 'simultane',
  manches: 3,
  colonnes: 4,
  couleurs: 6,
  essais: 10,
  doublons: false,
};

const ROOM: RoomView = {
  code: 'ABCD',
  status: 'finished',
  options: OPTIONS,
  hostId: 'p1',
  minPlayers: 2,
  maxPlayers: 2,
  players: [
    { id: 'p1', name: 'Tom', seat: 0, isHost: true, connected: true, isBot: false, standIn: false, disconnectedUntil: null },
    { id: 'p2', name: 'Léa', seat: 1, isHost: false, connected: true, isBot: false, standIn: false, disconnectedUntil: null },
  ],
  reconnectGraceMs: 30_000,
  deadlines: [null, null],
  deadlineDurationMs: null,
};

/** Match gagné par le siège 0, deux manches à une, les deux codes révélés. */
const GAME: GameView = {
  seat: 0,
  options: OPTIONS,
  phase: 'match-over',
  round: 3,
  leg: 0,
  codes: [
    [0, 1, 2, 3],
    [4, 5, 0, 1],
  ],
  submitted: [true, true],
  coders: [],
  decoders: [],
  myAttempts: [],
  attemptsOnMyCode: [],
  attemptsUsed: [6, 10],
  attemptsAllowed: [10, 10],
  attemptsRemaining: [4, 0],
  // `crackedIn[1]` : Léa a cassé le code de Tom en 6 essais. `crackedIn[0]` :
  // Tom n'a pas trouvé celui de Léa. Le bilan doit dire les deux.
  crackedIn: [null, 6],
  exhausted: [true, false],
  ready: [false, false],
  scores: [2, 1],
  target: 2,
  roundWinner: 0,
  winner: 0,
  canSubmitCode: false,
  canGuess: false,
  canReady: false,
};

interface Cas {
  room: RoomView;
  game: GameView;
  playerId: string;
}

/** Les deux présentations du même tableau : la scène du Train, et la main. */
describe.each([
  [
    'la scène du Train',
    ({ room, game, playerId }: Cas) =>
      render(
        <Arrivees room={room} game={game} playerId={playerId} syncing={false} joue={false} tableau onFermer={() => undefined} />,
      ),
  ],
  [
    'le tableau tenu dans la main',
    ({ room, game, playerId }: Cas) =>
      render(
        <ArriveesPoche
          room={room}
          game={game}
          playerId={playerId}
          syncing={false}
          joue={false}
          tableau
          commandes={EN_LIGNE}
          local={false}
          onFermer={() => undefined}
        />,
      ),
  ],
])('Les arrivées — %s', (_nom, rendre) => {
  it('propose REJOUER · ARCADE · PARTAGER sans perdre le bilan des codes', () => {
    rendre({ room: ROOM, game: GAME, playerId: 'p1' });

    expect(screen.getByRole('button', { name: /rejouer/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /arcade/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /partager/i })).toBeInTheDocument();

    // Le bilan protégé : les deux codes, et ce que chacun en a fait.
    expect(screen.getByText(/l’a trouvé en 6 essais/)).toBeInTheDocument();
    expect(screen.getByText(/ne l’(a|avez) pas trouvé/)).toBeInTheDocument();
  });

  it('cache REJOUER à qui n’est pas l’hôte, sans cacher la sortie', () => {
    rendre({ room: ROOM, game: { ...GAME, seat: 1 }, playerId: 'p2' });

    expect(screen.queryByRole('button', { name: /rejouer/i })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /arcade/i })).toBeInTheDocument();
  });

  it('laisse la fin de manche telle quelle : un bouton, pas un écran de fin', () => {
    rendre({
      room: { ...ROOM, status: 'playing' },
      game: { ...GAME, phase: 'round-over', scores: [1, 1], canReady: true },
      playerId: 'p1',
    });

    expect(screen.getByRole('button', { name: /manche suivante/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /partager/i })).not.toBeInTheDocument();
  });
});
