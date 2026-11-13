/**
 * « Réclamer la manche » (R73 bis, R81 bis), vu par l'écran.
 *
 * Le piège que ces tests tiennent : `claimableAt` et `autoCoded` sont indexés
 * **par siège**, alors que `deadlines` suit l'ordre de `players`. Les joueurs
 * sont donc rangés ici à l'envers de leurs sièges.
 */

import { describe, expect, it } from 'vitest';

import { DEFAULT_OPTIONS, type PlayerInfo, type RoomView } from '@mastommind/engine';

import { reclamation, refusReclamation } from './reclamation.js';

const joueur = (seat: number, name: string): PlayerInfo => ({
  id: `p${String(seat)}`,
  name,
  seat,
  connected: true,
  isHost: seat === 0,
  isBot: false,
  standIn: false,
  disconnectedUntil: null,
});

function table(patch: Partial<RoomView> = {}): RoomView {
  return {
    code: 'ABCD',
    status: 'playing',
    options: DEFAULT_OPTIONS,
    hostId: 'p0',
    minPlayers: 2,
    maxPlayers: 2,
    // Siège 1 d'abord : l'ordre de `players` n'est pas celui des sièges.
    players: [joueur(1, 'Margot'), joueur(0, 'Tom')],
    reconnectGraceMs: 60_000,
    deadlines: [null, null],
    deadlineDurationMs: null,
    claimableAt: [null, null],
    claimedBy: null,
    ...patch,
  };
}

describe('reclamation', () => {
  it('ne propose rien quand le serveur ne dit rien (ancien serveur)', () => {
    const room = table();
    delete room.claimableAt;
    delete room.claimedBy;
    expect(reclamation(room, 0, 10_000)).toEqual({ etat: 'aucune' });
  });

  it('ne propose rien hors partie', () => {
    expect(reclamation(table({ status: 'lobby', claimableAt: [1_000, null] }), 0, 10_000)).toEqual({
      etat: 'aucune',
    });
  });

  it('annonce l’instant où l’on pourra réclamer, tant que serverNow ne l’a pas dépassé', () => {
    expect(reclamation(table({ claimableAt: [130_000, null] }), 0, 10_000)).toEqual({
      etat: 'bientot',
      at: 130_000,
    });
  });

  it('ouvre le bouton une fois l’instant passé, pour le seul siège concerné', () => {
    const room = table({ claimableAt: [5_000, null] });
    expect(reclamation(room, 0, 10_000)).toEqual({ etat: 'possible' });
    expect(reclamation(room, 1, 10_000)).toEqual({ etat: 'aucune' });
  });

  it('lit `claimableAt` par siège, et `deadlines` dans l’ordre des joueurs', () => {
    // Tom (siège 0) a réclamé ; Margot (siège 1) est rangée en premier dans
    // `players`, son échéance est donc `deadlines[0]`.
    const room = table({ claimedBy: 0, claimableAt: [null, null], deadlines: [70_000, null] });
    expect(reclamation(room, 0, 10_000)).toEqual({ etat: 'en-cours', adversaire: 1, deadline: 70_000 });
    expect(reclamation(room, 1, 10_000)).toEqual({ etat: 'contre-moi', par: 0, deadline: 70_000 });
  });
});

describe('refusReclamation', () => {
  it.each([
    ['CLAIM_TOO_EARLY', 'info'],
    ['NOTHING_TO_CLAIM', 'info'],
    ['ALREADY_CLAIMED', 'info'],
  ] as const)('%s : un avis en clair, pas une alarme', (code, tone) => {
    const error = Object.assign(new Error('brut'), { code });
    const refus = refusReclamation(error);
    expect(refus.tone).toBe(tone);
    expect(refus.message).not.toBe('brut');
  });

  it('garde le message du serveur pour tout autre refus', () => {
    expect(refusReclamation(new Error('Le serveur ne répond pas'))).toEqual({
      message: 'Le serveur ne répond pas',
      tone: 'error',
    });
  });
});
