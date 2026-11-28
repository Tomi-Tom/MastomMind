/**
 * Le câblage du jeu, indépendant du transport.
 *
 * Le même code sert le serveur Node de développement et le Durable Object : ce
 * qui suit ne connaît de son serveur que trois gestes — écouter les connexions,
 * écouter un évènement, émettre vers une cible précise.
 *
 * Ce fichier ne connaît aucune règle du jeu et ne touche jamais au
 * `GameState` : il traduit des messages en appels au `RoomManager`, et des
 * erreurs métier en accusés de réception. **Tout ce qui sort vers un client
 * passe par `RoomManager.broadcast`**, donc par `viewFor` (R100, D15), sans
 * second chemin de sortie. C'est la seule propriété qui compte vraiment ici :
 * un code secret qui partirait dans une trame serait la pire des fautes.
 *
 * Noter que l'émetteur vise toujours `io.to(socketId)`, jamais une salle : à
 * MastomMind, **chaque siège reçoit sa propre vue**, et une diffusion à la
 * table entière serait exactement la fuite qu'on interdit.
 */

import type { Ack, ClientToServerEvents, ServerToClientEvents } from '@mastommind/engine';

import { RoomError, RoomManager, type RoomStore } from './rooms.js';

/** Une connexion, telle que ce câblage la voit. */
export interface WiredSocket {
  id: string;
  handshake: { address: string; headers: Record<string, unknown> };
  on<E extends keyof ClientToServerEvents>(event: E, handler: ClientToServerEvents[E]): void;
  on(event: 'disconnect', handler: () => void): void;
}

/**
 * Le serveur, tel que ce câblage le voit : la petite part que la façade
 * `ChannelIO` implémente. Elle se présente sous ce type par un cast, ses
 * gestionnaires n'étant pas typés évènement par évènement.
 */
export interface MinimalIO {
  on(event: 'connection', handler: (socket: WiredSocket) => void): void;
  to(target: string): {
    emit<E extends keyof ServerToClientEvents>(
      event: E,
      ...payload: Parameters<ServerToClientEvents[E]>
    ): void;
  };
}

/** Ce que le câblage rend à qui l'a monté. */
export interface Wired {
  manager: RoomManager;
}

/**
 * Ce qui identifie durablement l'auteur d'une requête.
 *
 * Derrière un proxy, l'adresse du socket est celle du proxy : c'est l'en-tête
 * de transfert qui porte le client. Sert uniquement à brider les rafales.
 */
function originOf(socket: {
  id: string;
  handshake: { address: string; headers: Record<string, unknown> };
}): string {
  const forwarded = socket.handshake.headers['x-forwarded-for'];
  const first = Array.isArray(forwarded) ? forwarded[0] : forwarded;
  if (typeof first === 'string' && first.length > 0) {
    return first.split(',')[0]?.trim() ?? socket.id;
  }
  return socket.handshake.address || socket.id;
}

/**
 * Monte l'aiguillage sur un serveur, avec un magasin facultatif.
 *
 * Sans magasin, les tables vivent en mémoire et meurent avec le processus —
 * c'est le serveur de développement. Avec, elles survivent au redémarrage :
 * c'est le Durable Object, qui range dans son propre stockage.
 */
export function wireGame(io: MinimalIO, store: RoomStore | null = null): Wired {
  const manager = new RoomManager(
    {
      toSocket: (socketId, payload) => {
        io.to(socketId).emit('sync', payload);
      },
      notice: (socketId, message, tone, code) => {
        io.to(socketId).emit('notice', { message, tone, code });
      },
    },
    store,
  );

  /**
   * Enveloppe commune : toute erreur métier revient au client via l'accusé,
   * avec son code machine quand elle vient du moteur (R120). Une erreur
   * imprévue ne dit rien de la partie — surtout pas ce qu'il aurait fallu
   * jouer.
   */
  function handle<T>(ack: ((result: Ack<T>) => void) | undefined, run: () => T): void {
    try {
      const data = run();
      ack?.({ ok: true, data });
    } catch (error) {
      if (!(error instanceof RoomError)) {
        console.error(error);
        ack?.({ ok: false, error: 'Une erreur inattendue est survenue' });
        return;
      }
      ack?.({ ok: false, error: error.message, code: error.code });
    }
  }

  io.on('connection', (socket) => {
    socket.on('room:create', (payload, ack) => {
      handle(ack, () =>
        manager.createRoom(socket.id, payload?.name, payload?.options, originOf(socket)),
      );
    });

    socket.on('room:join', (payload, ack) => {
      handle(ack, () =>
        manager.joinRoom(socket.id, payload?.code, payload?.name, payload?.token, originOf(socket)),
      );
    });

    socket.on('room:seat', (payload, ack) => {
      handle(ack, () => {
        manager.setSeat(socket.id, payload?.seat);
        return null;
      });
    });

    socket.on('room:add-bot', (payload, ack) => {
      handle(ack, () => {
        manager.addBot(socket.id, payload?.seat, payload?.level);
        return null;
      });
    });

    socket.on('room:bot-level', (payload, ack) => {
      handle(ack, () => {
        manager.setBotLevel(socket.id, payload?.level, payload?.seat);
        return null;
      });
    });

    socket.on('room:remove-bot', (payload, ack) => {
      handle(ack, () => {
        manager.removeBot(socket.id, payload?.seat);
        return null;
      });
    });

    socket.on('room:options', (payload, ack) => {
      handle(ack, () => {
        manager.setOptions(socket.id, payload?.options);
        return null;
      });
    });

    socket.on('room:start', (_payload, ack) => {
      handle(ack, () => {
        manager.startGame(socket.id);
        return null;
      });
    });

    socket.on('room:rematch', (_payload, ack) => {
      handle(ack, () => {
        manager.rematch(socket.id);
        return null;
      });
    });

    socket.on('room:leave', (_payload, ack) => {
      handle(ack, () => {
        manager.leave(socket.id);
        return null;
      });
    });

    // Les trois actions de jeu (R107). Le siège de l'auteur vient de la
    // session, jamais du message : un client ne peut pas jouer pour l'autre
    // (R109). Le moteur valide tout le reste (R122).
    socket.on('game:submit-code', (payload, ack) => {
      handle(ack, () => {
        manager.submitCode(socket.id, payload?.code);
        return null;
      });
    });

    socket.on('game:guess', (payload, ack) => {
      handle(ack, () => {
        manager.guess(socket.id, payload?.guess);
        return null;
      });
    });

    socket.on('game:ready', (_payload, ack) => {
      handle(ack, () => {
        manager.ready(socket.id);
        return null;
      });
    });

    // Réclamer la manche à un adversaire resté connecté sans proposer
    // (R73 bis, R81 bis). Le serveur vérifie tout : qui, quand, et depuis quand.
    socket.on('game:claim', (_payload, ack) => {
      handle(ack, () => {
        manager.claim(socket.id);
        return null;
      });
    });

    // Abandon explicite : même effet qu'un délai de reconnexion dépassé (R140).
    socket.on('game:resign', (_payload, ack) => {
      handle(ack, () => {
        manager.resign(socket.id);
        return null;
      });
    });

    socket.on('disconnect', () => {
      manager.disconnect(socket.id);
    });
  });

  return { manager };
}
