/**
 * Le canal temps réel, côté client.
 *
 * Reprend ce que Socket.IO rendait invisible : corréler une réponse à sa
 * demande, prévenir qui écoute, et se rouvrir tout seul après une coupure. Le
 * WebSocket natif, lui, existe partout — y compris là où aucune durée maximale
 * n'est imposée à une connexion, ce qui est toute la raison d'être du chantier.
 *
 * La fabrique de socket et l'horloge sont injectées : le canal se teste ainsi
 * entièrement sans réseau, et ne dépend d'aucun hôte — ni DOM, ni Node, ni
 * Worker. C'est indispensable ici, où le moteur est aussi importé par le
 * serveur et par le Durable Object.
 */

import {
  CLIENT_SILENCE_MS,
  HEARTBEAT_MS,
  type Ack,
  type NoticePayload,
  type SyncPayload,
} from './protocol.js';
import { decodeServerFrame, encodeFrame } from './transport.js';

/**
 * Ce que le canal attend d'une horloge.
 *
 * Le moteur n'a le droit de dépendre d'aucun hôte : les minuteries sont donc
 * décrites ici et lues sur l'objet global au moment de s'en servir — jamais
 * capturées au chargement, sans quoi une horloge simulée installée plus tard
 * resterait sans effet.
 */
export type TimerHandle = unknown;

export interface Timers {
  set: (run: () => void, delay: number) => TimerHandle;
  clear: (handle: TimerHandle) => void;
}

interface TimerHost {
  setTimeout?: (run: () => void, delay: number) => TimerHandle;
  clearTimeout?: (handle: TimerHandle) => void;
}

/** L'horloge de l'hôte, quelle qu'elle soit : navigateur, Node ou Worker. */
export const hostTimers: Timers = {
  set: (run, delay) => (globalThis as TimerHost).setTimeout?.(run, delay),
  clear: (handle) => {
    (globalThis as TimerHost).clearTimeout?.(handle);
  },
};

/** Ce que le canal attend d'un WebSocket, et rien de plus. */
export interface SocketLike {
  send: (data: string) => void;
  close: () => void;
  onopen: (() => void) | null;
  onclose: (() => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
  onerror: (() => void) | null;
}

/**
 * Ce que le canal sait émettre vers l'application.
 *
 * Les deux messages du contrat, plus les deux états de la connexion : c'est
 * exactement la surface que `App.tsx` écoutait sur Socket.IO, et c'est ce qui
 * permet de basculer sans toucher un écran.
 */
export interface ChannelEvents {
  connect: () => void;
  disconnect: () => void;
  sync: (payload: SyncPayload) => void;
  notice: (payload: NoticePayload) => void;
}

/** Au-delà, on considère que le serveur ne répondra plus. */
export const ACK_TIMEOUT_MS = 8_000;

/**
 * Attente entre deux tentatives de reconnexion.
 *
 * On double à chaque échec, jusqu'à un plafond : une coupure d'une heure ne
 * doit pas produire des milliers de tentatives, et une coupure d'une seconde ne
 * doit pas se faire attendre. Le délai de reconnexion du serveur est d'une
 * minute (R135) : le plafond reste bien en deçà pour qu'un joueur revienne
 * avant d'être déclaré forfait.
 */
const RETRY_MIN_MS = 500;
const RETRY_MAX_MS = 10_000;

interface Pending {
  resolve: (value: never) => void;
  reject: (reason: Error) => void;
  timer: TimerHandle;
}

type Listener = (payload: never) => void;

export class Channel {
  private socket: SocketLike | null = null;
  private nextId = 1;
  private readonly pending = new Map<number, Pending>();
  private readonly listeners = new Map<string, Set<Listener>>();
  private retryMs = RETRY_MIN_MS;
  private retryTimer: TimerHandle | null = null;
  private stopped = false;
  /** Prochain `ping`, tant que la connexion est ouverte. */
  private beatTimer: TimerHandle | null = null;
  /** Fermeture forcée si le serveur se tait `CLIENT_SILENCE_MS`. */
  private silenceTimer: TimerHandle | null = null;

  /** Vrai entre l'ouverture effective et la coupure. */
  connected = false;

  constructor(
    private readonly open: () => SocketLike,
    private readonly timers: Timers = hostTimers,
  ) {
    this.connectSocket();
  }

  // ── écoute ─────────────────────────────────────────────────────────────

  on<E extends keyof ChannelEvents>(event: E, handler: ChannelEvents[E]): void {
    const set = this.listeners.get(event) ?? new Set<Listener>();
    set.add(handler as Listener);
    this.listeners.set(event, set);
  }

  off<E extends keyof ChannelEvents>(event: E, handler: ChannelEvents[E]): void {
    this.listeners.get(event)?.delete(handler as Listener);
  }

  private emit(event: keyof ChannelEvents, payload?: unknown): void {
    for (const handler of this.listeners.get(event) ?? []) {
      (handler as (value: unknown) => void)(payload);
    }
  }

  // ── demandes ───────────────────────────────────────────────────────────

  /**
   * Émet une demande et attend l'accusé du serveur.
   *
   * Rejette dans trois cas, et il faut les trois : refus métier, silence
   * prolongé, et coupure de la connexion. Sans le troisième, un bouton
   * resterait bloqué jusqu'au délai de garde à chaque reconnexion.
   */
  request<T>(event: string, payload: unknown): Promise<T> {
    const socket = this.socket;
    if (!socket || !this.connected) {
      return Promise.reject(new Error('Pas de connexion au serveur'));
    }

    const id = this.nextId;
    this.nextId += 1;

    return new Promise<T>((resolve, reject) => {
      const timer = this.timers.set(() => {
        this.pending.delete(id);
        reject(new Error('Le serveur ne répond pas'));
      }, ACK_TIMEOUT_MS);

      this.pending.set(id, { resolve: resolve as (value: never) => void, reject, timer });
      socket.send(encodeFrame({ t: 'req', id, e: event, d: payload }));
    });
  }

  /**
   * Coupe volontairement, sans rouvrir toute seule.
   *
   * Reprend la sémantique de Socket.IO : après `disconnect`, plus aucune
   * tentative tant qu'on n'a pas rappelé `connect`.
   */
  disconnect(): void {
    this.stopped = true;
    this.stopHeartbeat();
    if (this.retryTimer !== null) this.timers.clear(this.retryTimer);
    this.retryTimer = null;
    this.socket?.close();
    this.socket = null;
    this.abortPending('Connexion fermée');
    if (this.connected) {
      this.connected = false;
      this.emit('disconnect');
    }
  }

  /** Rouvre après une coupure demandée, et réarme les reconnexions. */
  connect(): void {
    if (this.socket !== null) return;
    this.stopped = false;
    this.retryMs = RETRY_MIN_MS;
    this.connectSocket();
  }

  /** Ferme pour de bon : aucune reconnexion ne sera tentée. */
  close(): void {
    this.disconnect();
  }

  // ── plomberie ──────────────────────────────────────────────────────────

  private connectSocket(): void {
    if (this.stopped) return;
    const socket = this.open();
    this.socket = socket;

    socket.onopen = () => {
      this.connected = true;
      this.retryMs = RETRY_MIN_MS;
      this.startHeartbeat(socket);
      this.emit('connect');
    };

    socket.onmessage = (event) => {
      if (this.socket === socket) this.heard(socket);
      this.receive(event.data);
    };

    socket.onclose = () => {
      this.lost(socket);
    };

    socket.onerror = () => {
      // Rien à faire : la fermeture suit, et c'est elle qui décide.
    };
  }

  /**
   * La connexion est tombée, qu'elle l'ait dit ou non.
   *
   * Appelée par `onclose`, et par le battement de cœur quand le serveur s'est
   * tu trop longtemps : un réseau perdu sans fermeture ne déclenche aucun
   * `onclose` avant de longues minutes, et le joueur croirait jouer dans le
   * vide. Une seule fois par socket : la vraie fermeture qui suit une coupure
   * forcée ne doit rien rejouer.
   */
  private lost(socket: SocketLike): void {
    if (this.socket !== socket) return;
    this.stopHeartbeat();
    const wasConnected = this.connected;
    this.connected = false;
    this.socket = null;
    // Ce qui était en vol décrit une réponse qui n'arrivera jamais.
    this.abortPending('Connexion perdue');
    if (wasConnected) this.emit('disconnect');
    this.scheduleRetry();
  }

  /**
   * Battement de cœur : un `ping` toutes les `HEARTBEAT_MS`.
   *
   * Le `ping` est une demande ordinaire, dont la réponse n'est attendue par
   * personne : seul compte qu'un cadre revienne. Le nouveau serveur répond
   * `ok`, l'ancien Worker « Demande inconnue » — dans les deux cas, il vit.
   */
  private startHeartbeat(socket: SocketLike): void {
    this.stopHeartbeat();
    const beat = (): void => {
      this.beatTimer = null;
      if (this.socket !== socket || !this.connected) return;
      const id = this.nextId;
      this.nextId += 1;
      try {
        socket.send(encodeFrame({ t: 'req', id, e: 'ping', d: {} }));
      } catch {
        /* la fermeture suit, elle fera le ménage */
      }
      this.beatTimer = this.timers.set(beat, HEARTBEAT_MS);
    };
    this.beatTimer = this.timers.set(beat, HEARTBEAT_MS);
    this.heard(socket);
  }

  /** Un cadre est arrivé : le serveur vit, le compte à rebours repart. */
  private heard(socket: SocketLike): void {
    if (this.silenceTimer !== null) this.timers.clear(this.silenceTimer);
    this.silenceTimer = this.timers.set(() => {
      this.silenceTimer = null;
      if (this.socket !== socket) return;
      try {
        socket.close();
      } catch {
        /* déjà fermée */
      }
      this.lost(socket);
    }, CLIENT_SILENCE_MS);
  }

  private stopHeartbeat(): void {
    if (this.beatTimer !== null) this.timers.clear(this.beatTimer);
    if (this.silenceTimer !== null) this.timers.clear(this.silenceTimer);
    this.beatTimer = null;
    this.silenceTimer = null;
  }

  private scheduleRetry(): void {
    if (this.stopped || this.retryTimer !== null) return;
    const wait = this.retryMs;
    this.retryMs = Math.min(this.retryMs * 2, RETRY_MAX_MS);
    this.retryTimer = this.timers.set(() => {
      this.retryTimer = null;
      this.connectSocket();
    }, wait);
  }

  private receive(raw: unknown): void {
    const frame = decodeServerFrame(raw);
    // Un message illisible est ignoré : il ne doit ni casser la partie en
    // cours, ni faire tomber la connexion sur laquelle elle repose.
    if (!frame) return;

    if (frame.t === 'ev') {
      this.emit(frame.e, frame.d);
      return;
    }

    const waiting = this.pending.get(frame.id);
    if (!waiting) return;
    this.pending.delete(frame.id);
    this.timers.clear(waiting.timer);
    settle(waiting, frame.r);
  }

  private abortPending(reason: string): void {
    const waiting = [...this.pending.values()];
    this.pending.clear();
    for (const entry of waiting) {
      this.timers.clear(entry.timer);
      entry.reject(new Error(reason));
    }
  }
}

/**
 * Résout ou rejette, en conservant le code du refus.
 *
 * MastomMind distingue ses refus par un code machine (R120) : « mauvaise
 * longueur » se corrige sur place, « ce n'est pas la phase » demande d'attendre.
 * Le perdre en route reviendrait à afficher le même message dans les deux cas.
 */
function settle(waiting: Pending, result: Ack<unknown>): void {
  if (result.ok) {
    waiting.resolve(result.data as never);
    return;
  }
  const error: Error & { code?: string } = new Error(result.error);
  const code = (result as { code?: unknown }).code;
  if (typeof code === 'string') error.code = code;
  waiting.reject(error);
}
