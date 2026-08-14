/**
 * Assemblage du serveur : HTTP (client statique le cas échéant) + Socket.IO.
 *
 * Rien n'écoute ici. `index.ts` ouvre un port pour le développement et pour un
 * hébergement classique ; `api/socket.ts` exporte le même serveur pour une
 * plateforme qui gère elle-même l'écoute. Le montage est donc identique dans
 * les deux cas, ce qui évite qu'un chemin ne soit testé que d'un côté.
 *
 * Ce fichier ne connaît aucune règle du jeu et ne touche jamais au
 * `GameState` : il traduit des messages en appels au `RoomManager`, et des
 * erreurs métier en accusés de réception. Tout ce qui sort vers un client passe
 * par `RoomManager.broadcast`, donc par `viewFor` (R100, D15).
 */

import { existsSync } from 'node:fs';
import { createServer, type Server as HttpServer } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import express from 'express';
import { Server } from 'socket.io';

import {
  socketPathFor,
  type Ack,
  type ClientToServerEvents,
  type ServerToClientEvents,
} from '@mastommind/engine';

import { RoomError, RoomManager } from './rooms.js';

const here = dirname(fileURLToPath(import.meta.url));
const clientDist = join(here, '..', '..', 'client', 'dist');

/** Chemin effectif du canal, seule lecture d'environnement du montage. */
export const SOCKET_PATH = socketPathFor(process.env);

export function createMastomMindServer(): HttpServer {
  const app = express();
  app.get('/health', (_request, response) => {
    response.json({ ok: true });
  });

  // Quand le client buildé est là, le même processus le sert : une seule
  // origine, donc pas de CORS ni de configuration à dupliquer. Sur une
  // plateforme qui sert les fichiers statiques elle-même, ce bloc est inerte.
  if (existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get(/.*/, (_request, response) => {
      response.sendFile(join(clientDist, 'index.html'));
    });
  }

  const httpServer = createServer(app);
  const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
    path: SOCKET_PATH,
    addTrailingSlash: false,
    cors: { origin: true },
    // Aucun message légitime ne dépasse quelques centaines d'octets : on refuse
    // les charges utiles hors normes avant même de les analyser.
    maxHttpBufferSize: 16 * 1024,
  });

  const manager = new RoomManager({
    toSocket: (socketId, payload) => {
      io.to(socketId).emit('sync', payload);
    },
    notice: (socketId, message, tone, code) => {
      io.to(socketId).emit('notice', { message, tone, code });
    },
  });

  /**
   * Enveloppe commune : toute erreur métier revient au client via l'accusé,
   * avec son code machine quand elle vient du moteur (R120).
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

  /**
   * Ce qui identifie durablement l'auteur d'une requête. Derrière un proxy,
   * l'adresse du socket est celle du proxy : c'est l'en-tête de transfert qui
   * porte le client. Sert uniquement à brider les rafales.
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
        manager.addBot(socket.id, payload?.seat);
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

  return httpServer;
}
