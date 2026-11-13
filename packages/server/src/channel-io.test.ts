/**
 * Le battement de cœur, côté serveur et Worker (`ChannelIO`).
 *
 * Audit du 13 novembre, D4 : une socket qui ne répond plus sans se fermer
 * laissait le joueur « présent », et le serveur composait à sa place au bout
 * de 60 s. Le Durable Object branche la même façade : ce qui est vrai ici
 * l'est en production, une fois le Worker redéployé.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  decodeServerFrame,
  encodeFrame,
  SERVER_SILENCE_MS,
  type SyncPayload,
} from '@mastommind/engine';

import { ChannelIO, SILENCE_SWEEP_MS } from './channel-io.js';
import { COMPOSE_TIMEOUT_MS } from './rooms.js';
import { wireGame, type MinimalIO } from './wire.js';

function client(io: ChannelIO) {
  const frames: string[] = [];
  let closed = false;
  const session = io.attach(
    {
      send: (data) => frames.push(data),
      close: () => {
        closed = true;
      },
    },
    '198.51.100.4',
  );
  let next = 1;
  return {
    frames,
    get closed() {
      return closed;
    },
    send(e: string, d: unknown = {}) {
      const id = next;
      next += 1;
      session.receive(encodeFrame({ t: 'req', id, e, d }));
      return id;
    },
    reply(id: number): unknown {
      for (const raw of frames) {
        const frame = decodeServerFrame(raw);
        if (frame?.t === 'ack' && frame.id === id) return frame.r;
      }
      return null;
    },
    lastSync(): SyncPayload | null {
      for (let index = frames.length - 1; index >= 0; index -= 1) {
        const frame = decodeServerFrame(frames[index]);
        if (frame?.t === 'ev' && frame.e === 'sync') return frame.d as SyncPayload;
      }
      return null;
    },
  };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('battement de cœur', () => {
  it('répond au ping, sans passer par le jeu', () => {
    const io = new ChannelIO();
    const a = client(io);
    const id = a.send('ping');
    expect(a.reply(id)).toEqual({ ok: true, data: null });
  });

  it('ne ferme jamais un client qui n’a jamais battu (ancien client)', () => {
    const io = new ChannelIO();
    const a = client(io);
    a.send('room:leave');
    vi.advanceTimersByTime(10 * 60_000);
    expect(a.closed).toBe(false);
    expect(io.clientsCount).toBe(1);
  });

  it('garde un client qui bat toutes les 15 s', () => {
    const io = new ChannelIO();
    const a = client(io);
    for (let beat = 0; beat < 20; beat += 1) {
      a.send('ping');
      vi.advanceTimersByTime(15_000);
    }
    expect(a.closed).toBe(false);
  });

  it(`ferme un client qui a battu puis se tait ${String(SERVER_SILENCE_MS / 1000)} s`, () => {
    const io = new ChannelIO();
    const a = client(io);
    const b = client(io);
    a.send('ping');
    b.send('ping');
    for (let beat = 0; beat < 4; beat += 1) {
      vi.advanceTimersByTime(15_000);
      b.send('ping');
    }
    expect(a.closed).toBe(true);
    expect(b.closed).toBe(false);
    expect(io.clientsCount).toBe(1);
  });

  it('la connexion morte passe absente : la table gèle au lieu de composer à sa place', () => {
    const io = new ChannelIO();
    wireGame(io as unknown as MinimalIO);
    const a = client(io);
    const b = client(io);
    const created = a.send('room:create', { name: 'Tom' });
    const code = (a.reply(created) as { data: { code: string } }).data.code;
    b.send('room:join', { code, name: 'Margot' });
    a.send('room:start');
    a.send('game:submit-code', { code: [0, 1, 2, 3] });
    // Margot battait le cœur, puis son téléphone se met en veille sans rien fermer.
    b.send('ping');
    for (let elapsed = 0; elapsed < COMPOSE_TIMEOUT_MS + 30_000; elapsed += 15_000) {
      a.send('ping');
      vi.advanceTimersByTime(15_000);
    }
    expect(b.closed).toBe(true);
    const sync = a.lastSync();
    // Margot est absente avec son délai de retour ; personne n'a composé pour elle.
    expect(sync?.game?.phase).toBe('composing');
    expect(sync?.game?.submitted).toEqual([true, false]);
    expect(sync?.room.players.find((player) => player.seat === 1)?.connected).toBe(false);
    expect(sync?.room.autoCoded).toEqual([false, false]);
    // Repérée en moins de SERVER_SILENCE_MS + SILENCE_SWEEP_MS : avant les 60 s de composition.
    expect(SERVER_SILENCE_MS + SILENCE_SWEEP_MS).toBeLessThan(COMPOSE_TIMEOUT_MS);
  });
});
