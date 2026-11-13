/**
 * Le robot à la table : une réflexion d'humain, un rendez-vous par siège.
 *
 * Ce fichier ne force **pas** `MASTOMMIND_BOT_DELAY_MS` : il éprouve la
 * réflexion telle qu'elle tourne en production, sur une horloge simulée.
 * Audit du 13 novembre, P1-2 : le robot jouait toutes les 0,7 s et gagnait le
 * duel simultané en 4 s ; et chaque coup de l'humain le réarmait.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { BOT_PACE, type SyncPayload } from '@mastommind/engine';

import { RoomManager } from './rooms.js';

function table(level?: string, options: unknown = {}) {
  const last = new Map<string, SyncPayload>();
  const notices: { socketId: string; message: string; code?: string }[] = [];
  const manager = new RoomManager({
    toSocket: (socketId, payload) => last.set(socketId, payload),
    notice: (socketId, message, _tone, code) => notices.push({ socketId, message, code }),
  });
  manager.createRoom('h', 'Tom', options);
  manager.addBot('h', 1, level);
  const view = () => {
    const game = last.get('h')?.game;
    if (!game) throw new Error('aucune vue');
    return game;
  };
  return { manager, last, notices, view };
}

/** Le code de l'humain. */
const SEALED = [0, 1, 2, 3];

/** Lance la partie, laisse le robot composer, puis scelle : la recherche s'ouvre à l'instant. */
function openGuessing(context: ReturnType<typeof table>): void {
  context.manager.startGame('h');
  vi.advanceTimersByTime(BOT_PACE.composeMaxMs + 2_000);
  expect(context.view().submitted[1]).toBe(true);
  context.manager.submitCode('h', SEALED);
  expect(context.view().phase).toBe('guessing');
}

beforeEach(() => {
  delete process.env.MASTOMMIND_BOT_DELAY_MS;
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('le robot réfléchit comme un humain', () => {
  it('installé sans précision, il est « joueur », et le salon le dit', () => {
    const { last } = table();
    const bot = last.get('h')?.room.players.find((player) => player.isBot);
    expect(bot?.botLevel).toBe('joueur');
  });

  it('refuse un niveau inconnu, et se règle au salon par l’hôte', () => {
    const { manager, last } = table('redoutable');
    expect(last.get('h')?.room.players.find((p) => p.isBot)?.botLevel).toBe('redoutable');
    manager.setBotLevel('h', 'debutant');
    expect(last.get('h')?.room.players.find((p) => p.isBot)?.botLevel).toBe('debutant');
    expect(() => manager.setBotLevel('h', 'imbattable')).toThrow(/inconnu/);
    expect(() => manager.addBot('h', 1, 'imbattable')).toThrow();
  });

  it('compose en quelques secondes, puis ne propose pas avant 8 s', () => {
    const context = table();
    const { view } = context;
    openGuessing(context);
    // Plus jamais 0,7 s : rien avant le plancher de réflexion.
    vi.advanceTimersByTime(BOT_PACE.guessMinMs - 100);
    expect(view().attemptsUsed[1]).toBe(0);
    // Et la première proposition arrive dans les bornes, récit compris.
    vi.advanceTimersByTime(BOT_PACE.guessMaxMs + 5_000);
    expect(view().attemptsUsed[1]).toBeGreaterThanOrEqual(1);
  });

  it('casse un code 4 × 6 en plus d’une minute, et non plus en 4 s', () => {
    const context = table('redoutable', { essais: 15 });
    const { view } = context;
    openGuessing(context);
    let elapsed = 0;
    while (view().phase === 'guessing' && elapsed < 20 * 60_000) {
      vi.advanceTimersByTime(1_000);
      elapsed += 1_000;
    }
    expect(view().phase).toBe('round-over');
    expect(view().roundWinner).toBe(1);
    // Au moins trois essais de 8 s au plancher, plus la composition : bien
    // au-delà des 4,2 s mesurées par l'audit.
    expect(elapsed).toBeGreaterThan(30_000);
  });

  it('un humain qui propose toutes les 2 s ne l’empêche pas de jouer (rendez-vous par siège)', () => {
    const context = table('joueur', { essais: 15 });
    const { manager, view } = context;
    openGuessing(context);
    // L'humain mitraille des propositions sans espoir pendant une minute.
    const hopeless = [5, 5, 5, 5];
    for (let tick = 0; tick < 7; tick += 1) {
      if (view().canGuess) manager.guess('h', hopeless);
      vi.advanceTimersByTime(2_000);
    }
    vi.advanceTimersByTime(BOT_PACE.guessMaxMs + 3_000 - 14_000);
    // Une chance sur 1 296 que [5, 5, 5, 5] soit le code du robot : la manche
    // est alors finie, et il n'y a plus rien à vérifier.
    if (view().crackedIn[0] !== null) return;
    // Avant le correctif, chaque coup réarmait le robot : il n'aurait rien joué.
    expect(view().attemptsUsed[1]).toBeGreaterThanOrEqual(1);
  });

  it('gèle sa réflexion avec la table, et la reprend où elle en était', () => {
    const last = new Map<string, SyncPayload>();
    const manager = new RoomManager({
      toSocket: (socketId, payload) => last.set(socketId, payload),
      notice: () => undefined,
    });
    const host = manager.createRoom('h', 'Tom', {});
    manager.addBot('h', 1);
    manager.startGame('h');
    vi.advanceTimersByTime(BOT_PACE.composeMaxMs + 2_000);
    manager.submitCode('h', SEALED);
    // L'humain s'absente aussitôt : le robot n'a pas encore pu proposer.
    manager.disconnect('h');
    vi.advanceTimersByTime(55_000);
    manager.joinRoom('h2', host.code, 'Tom', host.token);
    expect(last.get('h2')?.game?.attemptsUsed[1]).toBe(0);
    // De retour, la réflexion reprend avec ce qui lui restait : au plus 40 s.
    vi.advanceTimersByTime(BOT_PACE.guessMaxMs + 5_000);
    expect(last.get('h2')?.game?.attemptsUsed[1]).toBeGreaterThanOrEqual(1);
  });
});
