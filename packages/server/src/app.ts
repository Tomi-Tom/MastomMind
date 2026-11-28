/**
 * Le salon sur un serveur HTTP Node : `/health` pour la santé, `CHANNEL_PATH`
 * pour le canal natif — exactement le protocole du Worker de production, et le
 * même câblage (`wireGame` sur `ChannelIO`).
 *
 * Sert au développement (Vite relaie `/ws` jusqu'ici) et aux sondes. Rien
 * n'écoute ici : `index.ts` ouvre le port, les sondes un port éphémère.
 */

import { createServer, type Server as HttpServer } from 'node:http';

import { CHANNEL_PATH } from '@mastommind/engine';

import { ChannelIO } from './channel-io.js';
import { wireGame, type MinimalIO } from './wire.js';
import { mountChannel } from './ws-node.js';

export function createMastomMindServer(): HttpServer {
  const channel = new ChannelIO();
  wireGame(channel as unknown as MinimalIO);

  const httpServer = createServer((request, response) => {
    if ((request.url ?? '').split('?')[0] === '/health') {
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(JSON.stringify({ ok: true }));
      return;
    }
    response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    response.end(`Rien ici. Le salon écoute sur ${CHANNEL_PATH}.`);
  });

  mountChannel(httpServer, channel);
  return httpServer;
}
