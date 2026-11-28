/**
 * La façade serveur du canal natif : ce que `wire.ts` manipule.
 *
 * Trois gestes, dans la forme qu'a gardée le câblage — `io.on('connection')`,
 * `socket.on(event, (payload, ack) => …)`, `io.to(cible).emit(…)` — et rien
 * d'autre : ni espaces de noms, ni repli en long-polling. À MastomMind, se
 * tromper de destinataire, c'est offrir un code secret à celui qui doit le
 * deviner (R98) : moins il y a de surface, moins il y a d'occasions.
 *
 * ## Ce qu'il faut savoir
 *
 * `io.to(x)` vise une connexion, et une seule : il n'y a pas de salles.
 * **Toute émission vise une connexion précise**, donc un siège précis. C'est
 * voulu, et c'est ce qui fait que le transport ne peut pas transformer un envoi
 * personnel en diffusion à la table.
 *
 * La façade ignore le transport sous elle : elle ne connaît que `send` et
 * `close`. C'est ce qui lui permet de servir aussi bien derrière un serveur
 * Node (paquet `ws`) que dans un Durable Object (`WebSocketPair`).
 */

import { randomUUID } from 'node:crypto';

import {
  decodeClientFrame,
  encodeFrame,
  hostTimers,
  SERVER_SILENCE_MS,
  type Ack,
  type TimerHandle,
  type Timers,
} from '@mastommind/engine';

/** Fréquence de la ronde qui ferme les connexions muettes. */
export const SILENCE_SWEEP_MS = 5_000;

/** Horloge et minuteries de la façade, injectables pour les tests. */
export interface ChannelIOOptions {
  now?: () => number;
  timers?: Timers;
}

/** Ce que la façade attend d'une connexion, et rien de plus. */
export interface ChannelSocket {
  send: (data: string) => void;
  close: () => void;
}

/** De quoi piloter une connexion attachée. */
export interface ChannelSession {
  id: string;
  receive: (raw: unknown) => void;
  close: () => void;
}

type Ack1 = (result: Ack<unknown>) => void;
type Handler = (payload: never, ack: Ack1) => void;

/** Ce que le câblage existant croit manipuler. */
export interface ShimSocket {
  id: string;
  handshake: { address: string; headers: Record<string, unknown> };
  on: (event: string, handler: Handler) => void;
  emit: (event: string, payload?: unknown) => void;
  disconnect: () => void;
}

interface Live {
  transport: ChannelSocket;
  socket: ShimSocket;
  handlers: Map<string, Handler>;
  /** Heure du dernier cadre reçu de ce client. */
  lastSeen: number;
  /** Le client bat le cœur (`ping`) : son silence veut dire coupure. */
  beating: boolean;
}

export class ChannelIO {
  private connection: ((socket: ShimSocket) => void) | null = null;
  private readonly live = new Map<string, Live>();
  private readonly now: () => number;
  private readonly timers: Timers;
  private sweepTimer: TimerHandle | null = null;

  /**
   * Seuls `close` et `error` libéraient un siège : un réseau tombé sans
   * fermeture (portable en veille, Wi-Fi perdu) laissait le joueur « présent »,
   * et le serveur composait à sa place au bout de 60 s (audit, D4). Un client
   * qui bat le cœur (`ping`, toutes les 15 s) et se tait
   * {@link SERVER_SILENCE_MS} est fermé ici : le câblage le marque absent, la
   * table gèle (R135), et il a une minute pour revenir.
   *
   * **Compatibilité** : la surveillance ne s'arme, pour une connexion, qu'au
   * premier `ping` reçu. Un client d'avant le battement n'est jamais fermé pour
   * son silence. Et un client récent face à l'ancien Worker reçoit « Demande
   * inconnue » à son `ping`, ce qui lui suffit.
   */
  constructor(options: ChannelIOOptions = {}) {
    this.now = options.now ?? (() => Date.now());
    this.timers = options.timers ?? hostTimers;
  }

  /** Le seul évènement de serveur qu'on imite. */
  on(event: 'connection', handler: (socket: ShimSocket) => void): void {
    if (event === 'connection') this.connection = handler;
  }

  /**
   * Une cible d'émission : une connexion. Une cible inconnue n'émet vers
   * personne — un siège qui vient de se déconnecter, typiquement.
   */
  to(target: string): { emit: (event: string, payload?: unknown) => void } {
    return {
      emit: (event, payload) => {
        const entry = this.live.get(target);
        if (entry) this.push(entry, event, payload);
      },
    };
  }

  /** Le nombre de connexions ouvertes, pour les sondes de diagnostic. */
  get clientsCount(): number {
    return this.live.size;
  }

  attach(
    transport: ChannelSocket,
    address: string,
    headers: Record<string, unknown> = {},
  ): ChannelSession {
    const id = randomUUID();
    const handlers = new Map<string, Handler>();

    const socket: ShimSocket = {
      id,
      handshake: { address, headers },
      on: (event, handler) => {
        handlers.set(event, handler);
      },
      emit: (event, payload) => {
        const self = this.live.get(id);
        if (self) this.push(self, event, payload);
      },
      disconnect: () => {
        this.detach(id);
        transport.close();
      },
    };

    const entry: Live = { transport, socket, handlers, lastSeen: this.now(), beating: false };
    this.live.set(id, entry);
    this.connection?.(socket);

    return {
      id,
      receive: (raw) => {
        this.receive(id, raw);
      },
      close: () => {
        this.detach(id);
      },
    };
  }

  // ── plomberie ──────────────────────────────────────────────────────────

  private push(entry: Live, event: string, payload: unknown): void {
    // Le nom d'évènement n'est pas contraint ici, mais le décodage côté client
    // n'accepte que `sync` et `notice` : le contrat tient des deux bouts.
    entry.transport.send(encodeFrame({ t: 'ev', e: event as 'sync' | 'notice', d: payload }));
  }

  private receive(id: string, raw: unknown): void {
    const entry = this.live.get(id);
    if (!entry) return;

    entry.lastSeen = this.now();
    const frame = decodeClientFrame(raw);
    // Un cadre illisible est ignoré : couper la connexion pour un octet de
    // travers ferait boucler un client déjà en peine.
    if (!frame) return;

    const reply: Ack1 = (result) => {
      entry.transport.send(encodeFrame({ t: 'ack', id: frame.id, r: result }));
    };

    // Le battement de cœur ne regarde que le transport : il ne touche ni au
    // jeu ni au câblage, et il est répondu ici, sans aller plus loin.
    if (frame.e === 'ping') {
      if (!entry.beating) {
        entry.beating = true;
        this.startSweep();
      }
      reply({ ok: true, data: null });
      return;
    }

    const handler = entry.handlers.get(frame.e);

    if (!handler) {
      reply({ ok: false, error: 'Demande inconnue' });
      return;
    }

    try {
      handler(frame.d as never, reply);
    } catch (error) {
      // `wire.ts` attrape déjà ses erreurs métier ; ce filet ne sert qu'à ce
      // qu'une exception imprévue n'abatte pas la connexion. On ne journalise
      // que le nom de la demande — jamais sa charge utile, qui peut contenir
      // un code secret en cours de composition (R98).
      console.error('Demande en échec', frame.e);
      reply({ ok: false, error: 'Une erreur inattendue est survenue' });
    }
  }

  /**
   * Ronde des silences. Elle ne tourne que tant qu'un client bat le cœur : un
   * serveur sans joueur, ou avec d'anciens clients seulement, ne réveille
   * personne pour rien — c'est aussi ce qui laisse le Durable Object dormir.
   */
  private startSweep(): void {
    if (this.sweepTimer !== null) return;
    const sweep = (): void => {
      this.sweepTimer = null;
      const now = this.now();
      let beating = 0;
      for (const [id, entry] of [...this.live]) {
        if (!entry.beating) continue;
        if (now - entry.lastSeen > SERVER_SILENCE_MS) {
          this.detach(id);
          try {
            entry.transport.close();
          } catch {
            /* déjà fermée */
          }
        } else {
          beating += 1;
        }
      }
      if (beating > 0) this.sweepTimer = this.timers.set(sweep, SILENCE_SWEEP_MS);
    };
    this.sweepTimer = this.timers.set(sweep, SILENCE_SWEEP_MS);
  }

  private detach(id: string): void {
    const entry = this.live.get(id);
    if (!entry) return;
    this.live.delete(id);

    // Prévenu en dernier : le gestionnaire va diffuser aux sièges restants, et
    // cette connexion ne doit plus en faire partie.
    const bye = entry.handlers.get('disconnect');
    try {
      bye?.(undefined as never, () => undefined);
    } catch (error) {
      console.error('Fermeture mal refermée', error);
    }
  }
}
