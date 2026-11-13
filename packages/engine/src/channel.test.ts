/**
 * Le canal côté client : corréler les accusés, survivre aux coupures.
 *
 * C'est la pièce que Socket.IO fournissait et qu'il faut désormais tenir
 * soi-même. Trois comportements comptent plus que les autres :
 *
 * - **une demande obtient sa réponse, et pas celle du voisin** — deux clics
 *   rapprochés ne doivent jamais voir leurs accusés échangés, sans quoi une
 *   proposition pourrait se voir attribuer le verdict d'une autre ;
 * - **une coupure ne laisse aucun bouton bloqué** — toute demande en vol est
 *   rejetée, sinon l'écran attend une réponse qui ne viendra jamais ;
 * - **le code du refus survit au voyage** (R120), car c'est lui qui distingue
 *   « mauvaise longueur » de « ce n'est pas la phase ».
 *
 * La fabrique de socket est injectée : ces tests n'ouvrent aucune connexion.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { decodeClientFrame, encodeFrame } from './transport.js';

import { Channel, type SocketLike } from './channel.js';
import { CLIENT_SILENCE_MS, HEARTBEAT_MS } from './protocol.js';

/** Un WebSocket de laboratoire, piloté à la main. */
class FakeSocket implements SocketLike {
  static last: FakeSocket | null = null;
  static opened = 0;

  onopen: (() => void) | null = null;
  onclose: (() => void) | null = null;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror: (() => void) | null = null;

  readonly sent: string[] = [];
  closed = false;

  constructor() {
    FakeSocket.last = this;
    FakeSocket.opened += 1;
  }

  send(data: string): void {
    this.sent.push(data);
  }

  close(): void {
    this.closed = true;
  }

  /** Le serveur accepte la connexion. */
  open(): void {
    this.onopen?.();
  }

  /** Le serveur envoie un message. */
  receive(frame: unknown): void {
    this.onmessage?.({ data: encodeFrame(frame as never) });
  }

  /** La connexion tombe. */
  drop(): void {
    this.closed = true;
    this.onclose?.();
  }

  /** La dernière demande émise, décodée. */
  lastRequest(): { id: number; e: string; d: unknown } {
    const raw = this.sent.at(-1);
    const frame = decodeClientFrame(raw);
    if (!frame) throw new Error('aucune demande lisible');
    return frame;
  }
}

let channel: Channel;

function connect(): FakeSocket {
  const socket = FakeSocket.last;
  if (!socket) throw new Error('aucune socket ouverte');
  socket.open();
  return socket;
}

beforeEach(() => {
  vi.useFakeTimers();
  FakeSocket.last = null;
  FakeSocket.opened = 0;
  channel = new Channel(() => new FakeSocket());
});

afterEach(() => {
  channel.close();
  vi.useRealTimers();
});

describe('la connexion', () => {
  it('s’annonce ouverte et prévient qui écoute', () => {
    const seen: string[] = [];
    channel.on('connect', () => seen.push('connect'));
    expect(channel.connected).toBe(false);

    connect();

    expect(channel.connected).toBe(true);
    expect(seen).toEqual(['connect']);
  });

  it('se rouvre toute seule après une coupure', () => {
    connect();
    expect(FakeSocket.opened).toBe(1);

    FakeSocket.last?.drop();
    expect(channel.connected).toBe(false);

    vi.advanceTimersByTime(10_000);
    expect(FakeSocket.opened).toBeGreaterThan(1);
  });

  it('espace ses tentatives au lieu de marteler le serveur', () => {
    connect();
    FakeSocket.last?.drop();

    vi.advanceTimersByTime(1);
    const immédiat = FakeSocket.opened;
    vi.advanceTimersByTime(30_000);
    const après = FakeSocket.opened;

    // Quelques tentatives en trente secondes, pas des centaines. Et il en faut
    // bien quelques-unes : le délai de reconnexion du serveur est d'une minute.
    expect(après - immédiat).toBeLessThan(12);
    expect(après).toBeGreaterThan(immédiat);
  });

  it('ne prévient plus un auditeur retiré', () => {
    const seen: string[] = [];
    const handler = (): void => void seen.push('connect');
    channel.on('connect', handler);
    channel.off('connect', handler);
    connect();
    expect(seen).toEqual([]);
  });
});

describe('les demandes', () => {
  it('numérote chaque demande', () => {
    const socket = connect();
    // Ces demandes n'auront jamais de réponse : la fermeture les rejettera, et
    // un rejet que personne n'attend reste un rejet — on le déclare ici.
    const ignore = (): undefined => undefined;
    void channel.request('room:start', null).catch(ignore);
    const first = socket.lastRequest().id;
    void channel.request('room:leave', null).catch(ignore);
    expect(socket.lastRequest().id).not.toBe(first);
  });

  it('rend la donnée quand le serveur accepte', async () => {
    const socket = connect();
    const promise = channel.request<{ code: string }>('room:create', { name: 'Tom' });
    const { id } = socket.lastRequest();

    socket.receive({ t: 'ack', id, r: { ok: true, data: { code: 'ABCD' } } });

    await expect(promise).resolves.toEqual({ code: 'ABCD' });
  });

  it('rejette avec le message du serveur quand il refuse', async () => {
    const socket = connect();
    const promise = channel.request('room:start', null);
    const { id } = socket.lastRequest();

    socket.receive({ t: 'ack', id, r: { ok: false, error: 'Seul l’hôte peut lancer la partie' } });

    await expect(promise).rejects.toThrow('Seul l’hôte peut lancer la partie');
  });

  it('conserve le code machine du refus (R120)', async () => {
    const socket = connect();
    const promise = channel.request('game:guess', { guess: [0, 1] });
    const { id } = socket.lastRequest();

    socket.receive({ t: 'ack', id, r: { ok: false, error: 'Proposition invalide', code: 'BAD_LENGTH' } });

    // `then` à deux branches plutôt que `catch` : la promesse tenue et la
    // promesse rompue n'ont pas le même type, et seule la seconde nous
    // intéresse ici.
    const error = await promise.then(
      () => null,
      (reason: unknown) => reason as Error & { code?: string },
    );
    expect(error).not.toBeNull();
    expect(error?.code).toBe('BAD_LENGTH');
  });

  it('ne confond jamais deux réponses', async () => {
    const socket = connect();
    const first = channel.request<string>('room:start', null);
    const idOne = socket.lastRequest().id;
    const second = channel.request<string>('room:leave', null);
    const idTwo = socket.lastRequest().id;

    // Le serveur répond dans le désordre, ce qu'il a parfaitement le droit de faire.
    socket.receive({ t: 'ack', id: idTwo, r: { ok: true, data: 'deux' } });
    socket.receive({ t: 'ack', id: idOne, r: { ok: true, data: 'un' } });

    await expect(first).resolves.toBe('un');
    await expect(second).resolves.toBe('deux');
  });

  it('ignore un accusé qui ne correspond à rien', async () => {
    const socket = connect();
    const promise = channel.request<string>('room:start', null);
    const { id } = socket.lastRequest();

    socket.receive({ t: 'ack', id: id + 999, r: { ok: true, data: 'perdu' } });
    socket.receive({ t: 'ack', id, r: { ok: true, data: 'bon' } });

    await expect(promise).resolves.toBe('bon');
  });

  it('renonce quand le serveur ne répond jamais', async () => {
    connect();
    const promise = channel.request('room:start', null);
    const assertion = expect(promise).rejects.toThrow(/ne répond pas/);
    await vi.advanceTimersByTimeAsync(30_000);
    await assertion;
  });

  it('rejette ce qui était en vol quand la connexion tombe', async () => {
    const socket = connect();
    const promise = channel.request('game:guess', { guess: [0, 1, 2, 3] });
    const assertion = expect(promise).rejects.toThrow(/connexion/i);
    socket.drop();
    await assertion;
  });

  it('refuse d’émettre tant que rien n’est ouvert', async () => {
    await expect(channel.request('room:start', null)).rejects.toThrow(/connexion/i);
  });
});

describe('les messages poussés par le serveur', () => {
  it('transmet un état à qui l’écoute', () => {
    const socket = connect();
    const received: unknown[] = [];
    channel.on('sync', (payload) => received.push(payload));

    socket.receive({ t: 'ev', e: 'sync', d: { room: 'ici' } });

    expect(received).toEqual([{ room: 'ici' }]);
  });

  it('ignore un message illisible sans rien casser', () => {
    const socket = connect();
    const received: unknown[] = [];
    channel.on('sync', (payload) => received.push(payload));

    socket.onmessage?.({ data: 'pas du json' });
    socket.receive({ t: 'ev', e: 'sync', d: 'après' });

    expect(received).toEqual(['après']);
  });
});

describe('la coupure demandée', () => {
  it('ferme sans rouvrir toute seule', () => {
    connect();
    expect(FakeSocket.opened).toBe(1);

    channel.disconnect();
    expect(channel.connected).toBe(false);

    vi.advanceTimersByTime(60_000);
    expect(FakeSocket.opened).toBe(1);
  });

  it('rouvre quand on le lui demande', () => {
    connect();
    channel.disconnect();

    channel.connect();
    connect();

    expect(channel.connected).toBe(true);
    expect(FakeSocket.opened).toBe(2);
  });

  it('reprend ses reconnexions après une réouverture', () => {
    connect();
    channel.disconnect();
    channel.connect();
    connect();

    FakeSocket.last?.drop();
    vi.advanceTimersByTime(10_000);
    expect(FakeSocket.opened).toBeGreaterThan(2);
  });
});

describe('battement de cœur', () => {
  /** Les `ping` émis sur cette socket. */
  function pings(socket: FakeSocket): number {
    return socket.sent.filter((raw) => decodeClientFrame(raw)?.e === 'ping').length;
  }

  it(`envoie un ping toutes les ${String(HEARTBEAT_MS / 1000)} s tant que la connexion vit`, () => {
    const socket = connect();
    vi.advanceTimersByTime(HEARTBEAT_MS - 1);
    expect(pings(socket)).toBe(0);
    vi.advanceTimersByTime(1);
    expect(pings(socket)).toBe(1);
    // Le serveur répond : la connexion reste ouverte indéfiniment.
    for (let beat = 0; beat < 10; beat += 1) {
      socket.receive({ t: 'ack', id: socket.lastRequest().id, r: { ok: true, data: null } });
      vi.advanceTimersByTime(HEARTBEAT_MS);
    }
    expect(pings(socket)).toBe(11);
    expect(socket.closed).toBe(false);
    expect(channel.connected).toBe(true);
  });

  it('l’ancien Worker répond « Demande inconnue » : cela suffit à le croire vivant', () => {
    const socket = connect();
    for (let beat = 0; beat < 6; beat += 1) {
      vi.advanceTimersByTime(HEARTBEAT_MS);
      socket.receive({ t: 'ack', id: socket.lastRequest().id, r: { ok: false, error: 'Demande inconnue' } });
    }
    expect(socket.closed).toBe(false);
    expect(channel.connected).toBe(true);
  });

  it(`sans rien recevoir pendant ${String(CLIENT_SILENCE_MS / 1000)} s, ferme, émet disconnect et se reconnecte`, () => {
    const socket = connect();
    const lost = vi.fn();
    channel.on('disconnect', lost);
    vi.advanceTimersByTime(CLIENT_SILENCE_MS - 1);
    expect(lost).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(socket.closed).toBe(true);
    expect(lost).toHaveBeenCalledTimes(1);
    expect(channel.connected).toBe(false);
    // La vraie fermeture, quand elle finit par arriver, ne rejoue rien.
    socket.drop();
    expect(lost).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(500);
    expect(FakeSocket.opened).toBe(2);
  });

  it('une demande en vol est rejetée quand le silence coupe la connexion', async () => {
    connect();
    const pending = channel.request('game:guess', { guess: [0, 1, 2, 3] });
    vi.advanceTimersByTime(CLIENT_SILENCE_MS);
    await expect(pending).rejects.toThrow();
  });

  it('se tait après un `disconnect` volontaire', () => {
    const socket = connect();
    channel.disconnect();
    vi.advanceTimersByTime(HEARTBEAT_MS * 4);
    expect(pings(socket)).toBe(0);
    expect(FakeSocket.opened).toBe(1);
  });
});
