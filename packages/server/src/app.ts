/**
 * Assemblage du serveur : HTTP (client statique le cas échéant) + les canaux.
 *
 * Rien n'écoute ici. `index.ts` ouvre un port pour le développement et pour un
 * hébergement classique ; `api/socket.ts` exporte le même serveur pour une
 * plateforme qui gère elle-même l'écoute. Le montage est donc identique dans
 * les deux cas, ce qui évite qu'un chemin ne soit testé que d'un côté.
 *
 * Deux transports peuvent cohabiter : Socket.IO, historique, et le canal
 * WebSocket natif, qui est celui du Durable Object. L'aiguillage, lui, est
 * unique — il vit dans `wire.ts` et ne connaît ni l'un ni l'autre.
 */

import { existsSync } from 'node:fs';
import { createServer, type Server as HttpServer } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import express from 'express';
import { Server } from 'socket.io';

import {
  socketPathFor,
  MAX_FRAME_BYTES,
  type ClientToServerEvents,
  type ServerToClientEvents,
} from '@mastommind/engine';

import { ChannelIO } from './channel-io.js';
import { wireGame, type MinimalIO } from './wire.js';
import { mountChannel } from './ws-node.js';

const here = dirname(fileURLToPath(import.meta.url));
const clientDist = join(here, '..', '..', 'client', 'dist');

/** Chemin effectif du canal Socket.IO, seule lecture d'environnement du montage. */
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
    maxHttpBufferSize: MAX_FRAME_BYTES,
  });

  wireGame(io as unknown as MinimalIO);

  // Le canal natif, à côté de Socket.IO et non à sa place, et **éteint par
  // défaut**. Les deux transports ont chacun leur gestionnaire, donc leurs
  // tables : une table ouverte sur l'un est invisible depuis l'autre. Tant que
  // la bascule n'est pas faite, on ne l'allume que sur demande explicite —
  // et la sonde d'endurance, elle, le demande.
  if (process.env.MASTOMMIND_NATIVE_CHANNEL === '1') {
    const channel = new ChannelIO();
    wireGame(channel as unknown as MinimalIO);
    mountChannel(httpServer, channel);
  }

  return httpServer;
}
