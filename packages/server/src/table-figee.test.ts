/**
 * Une table ne reste plus figée, et le serveur ne compose plus en silence.
 *
 * Audit du 13 novembre, P2-5 : un adversaire connecté qui ne joue plus figeait
 * la table pour toujours (simulé 3 h) ; et une connexion à moitié morte se
 * faisait passer pour présente, si bien que le serveur composait à sa place.
 * Et P1-1 : le Worker de production appliquait 60 s sur chaque proposition.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  CLAIM_GRACE_MS,
  CLAIM_IDLE_MS,
  decodeServerFrame,
  encodeFrame,
  type SyncPayload,
} from '@mastommind/engine';

import { ChannelIO } from './channel-io.js';
import { COMPOSE_TIMEOUT_MS, RoomError, RoomManager } from './rooms.js';
import { wireGame, type MinimalIO } from './wire.js';

function duo(options: unknown = {}) {
  const last = new Map<string, SyncPayload>();
  const notices: { socketId: string; message: string; code?: string }[] = [];
  const manager = new RoomManager({
    toSocket: (socketId, payload) => last.set(socketId, payload),
    notice: (socketId, message, _tone, code) => notices.push({ socketId, message, code }),
  });
  const host = manager.createRoom('s0', 'Tom', options);
  const guest = manager.joinRoom('s1', host.code, 'Margot');
  manager.startGame('s0');
  const room = () => {
    const payload = last.get('s0');
    if (!payload) throw new Error('rien reçu');
    return payload.room;
  };
  const game = (seat: number) => {
    const view = last.get(`s${String(seat)}`)?.game;
    if (!view) throw new Error('aucune vue');
    return view;
  };
  return { manager, last, notices, host, guest, room, game };
}

/** Une proposition fausse : le code adverse avec la première couleur décalée. */
function wrong(context: ReturnType<typeof duo>, seat: number): number[] {
  const target = context.game(1 - seat).codes[1 - seat] ?? [];
  return target.map((colour, index) => (index === 0 ? (colour + 1) % 6 : colour));
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('réclamer la manche (R73 bis, R81 bis)', () => {
  it('simultané : A est à sec, B ne joue plus ; A réclame après 2 min, B a 60 s, puis la manche revient à A', () => {
    const context = duo({ essais: 8 });
    const { manager } = context;
    manager.submitCode('s0', [0, 1, 2, 3]);
    manager.submitCode('s1', [3, 2, 1, 0]);
    for (let index = 0; index < 8; index += 1) manager.guess('s0', wrong(context, 0));
    expect(context.game(0).exhausted[0]).toBe(true);

    // Rien à réclamer pour B, et pas encore pour A.
    const opensAt = context.room().claimableAt?.[0];
    expect(opensAt).toBe(Date.now() + CLAIM_IDLE_MS);
    expect(context.room().claimableAt?.[1]).toBeNull();
    expect(() => manager.claim('s0')).toThrow(/encore un peu/);
    expect(() => manager.claim('s1')).toThrow(RoomError);

    vi.advanceTimersByTime(CLAIM_IDLE_MS);
    manager.claim('s0');
    expect(context.room().claimedBy).toBe(0);
    // Margot voit son échéance, comme une échéance de composition.
    const margot = context.room().players.findIndex((player) => player.seat === 1);
    expect(context.room().deadlines[margot]).toBe(Date.now() + CLAIM_GRACE_MS);
    expect(context.room().deadlineDurationMs).toBe(CLAIM_GRACE_MS);
    expect(context.notices.some((entry) => /réclame la manche/.test(entry.message))).toBe(true);

    vi.advanceTimersByTime(CLAIM_GRACE_MS);
    expect(context.game(0).phase).toBe('round-over');
    expect(context.game(0).roundWinner).toBe(0);
    expect(context.game(0).scores).toEqual([1, 0]);
    expect(context.notices.some((entry) => /revient à Tom/.test(entry.message))).toBe(true);
  });

  it('une proposition de B annule la réclamation et remet l’attente à zéro', () => {
    const context = duo({ essais: 8 });
    const { manager } = context;
    manager.submitCode('s0', [0, 1, 2, 3]);
    manager.submitCode('s1', [3, 2, 1, 0]);
    for (let index = 0; index < 8; index += 1) manager.guess('s0', wrong(context, 0));
    vi.advanceTimersByTime(CLAIM_IDLE_MS);
    manager.claim('s0');
    vi.advanceTimersByTime(CLAIM_GRACE_MS - 1_000);
    manager.guess('s1', wrong(context, 1));
    expect(context.room().claimedBy).toBeNull();
    expect(context.room().claimableAt?.[0]).toBe(Date.now() + CLAIM_IDLE_MS);
    vi.advanceTimersByTime(5_000);
    expect(context.game(0).phase).toBe('guessing');
  });

  it('alterné : le codeur réclame au décodeur qui dort', () => {
    const context = duo({ mode: 'alterne' });
    const { manager } = context;
    const coder = context.game(0).coders[0] ?? 0;
    manager.submitCode(`s${String(coder)}`, [0, 1, 2, 3]);
    expect(context.game(0).phase).toBe('guessing');
    vi.advanceTimersByTime(CLAIM_IDLE_MS);
    manager.claim(`s${String(coder)}`);
    vi.advanceTimersByTime(CLAIM_GRACE_MS);
    expect(context.game(0).phase).toBe('round-over');
    expect(context.game(0).roundWinner).toBe(coder);
  });

  it('H6 tient : deux joueurs qui cherchent encore n’ont rien à réclamer, même après une heure', () => {
    const context = duo();
    context.manager.submitCode('s0', [0, 1, 2, 3]);
    context.manager.submitCode('s1', [3, 2, 1, 0]);
    vi.advanceTimersByTime(60 * 60_000);
    expect(context.room().claimableAt).toEqual([null, null]);
    expect(context.game(0).attemptsUsed).toEqual([0, 0]);
  });

  it('une coupure annule la réclamation : l’absent a son délai de retour, pas un forfait de manche', () => {
    const context = duo({ essais: 8 });
    const { manager } = context;
    manager.submitCode('s0', [0, 1, 2, 3]);
    manager.submitCode('s1', [3, 2, 1, 0]);
    for (let index = 0; index < 8; index += 1) manager.guess('s0', wrong(context, 0));
    vi.advanceTimersByTime(CLAIM_IDLE_MS);
    manager.claim('s0');
    manager.disconnect('s1');
    expect(context.room().claimedBy).toBeNull();
    vi.advanceTimersByTime(CLAIM_GRACE_MS - 5_000);
    manager.joinRoom('s1b', context.host.code, 'Margot', context.guest.token);
    // De retour : la manche continue, et l'attente de deux minutes repart.
    vi.advanceTimersByTime(10_000);
    expect(context.game(0).phase).toBe('guessing');
    expect(context.room().claimableAt?.[0]).toBe(Date.now() - 10_000 + CLAIM_IDLE_MS);
  });
});

describe('le serveur ne compose plus en silence (R54 bis)', () => {
  it('le dit à l’intéressé (AUTO_CODE), à l’autre, et le garde dans RoomView', () => {
    const context = duo();
    context.manager.submitCode('s1', [0, 1, 2, 3]);
    vi.advanceTimersByTime(COMPOSE_TIMEOUT_MS + 100);
    expect(context.game(0).phase).toBe('guessing');
    const mine = context.notices.find((entry) => entry.socketId === 's0');
    expect(mine?.code).toBe('AUTO_CODE');
    expect(mine?.message).toMatch(/votre code/);
    expect(context.notices.some((entry) => entry.socketId === 's1' && /Tom n’a pas composé/.test(entry.message))).toBe(true);
    expect(context.room().autoCoded).toEqual([true, false]);
  });
});

describe('la pile du Worker (ChannelIO + wireGame) : aucune échéance sur une proposition (P1-1)', () => {
  /** Un client du canal natif, tel que le Durable Object le branche. */
  function client(io: ChannelIO) {
    const frames: string[] = [];
    const session = io.attach({ send: (data) => frames.push(data), close: () => undefined }, '203.0.113.7');
    let next = 1;
    return {
      frames,
      send(e: string, d: unknown) {
        session.receive(encodeFrame({ t: 'req', id: next, e, d }));
        next += 1;
      },
      lastSync(): SyncPayload | null {
        for (let index = frames.length - 1; index >= 0; index -= 1) {
          const frame = decodeServerFrame(frames[index]);
          if (frame?.t === 'ev' && frame.e === 'sync') return frame.d as SyncPayload;
        }
        return null;
      },
      ack(): unknown {
        const frame = decodeServerFrame(frames.find((raw) => decodeServerFrame(raw)?.t === 'ack'));
        return frame?.t === 'ack' ? frame.r : null;
      },
    };
  }

  it('deux joueurs inactifs 70 s en recherche : aucune échéance, aucun essai joué (sonde-duo)', () => {
    const io = new ChannelIO();
    wireGame(io as unknown as MinimalIO);
    const a = client(io);
    const b = client(io);
    a.send('room:create', { name: 'Sonde A' });
    const created = a.ack() as { ok: true; data: { code: string } };
    b.send('room:join', { code: created.data.code, name: 'Sonde B' });
    a.send('room:start', {});
    a.send('game:submit-code', { code: [0, 1, 2, 3] });
    b.send('game:submit-code', { code: [3, 2, 1, 0] });
    expect(a.lastSync()?.game?.phase).toBe('guessing');
    vi.advanceTimersByTime(70_000);
    const sync = a.lastSync();
    expect(sync?.room.deadlines).toEqual([null, null]);
    expect(sync?.room.deadlineDurationMs).toBeNull();
    expect(sync?.game?.attemptsUsed).toEqual([0, 0]);
  });
});
