/**
 * Le canal natif, monté sur un serveur HTTP Node.
 *
 * Implémentation « ici et maintenant » du transport : elle sert à l'éprouver
 * contre le serveur existant, sans rien déployer et sans retirer Socket.IO, qui
 * continue de tourner à côté. Le jour où le salon déménage définitivement dans
 * un Worker, seul ce fichier est remplacé — la façade et le canal client ne
 * bougent pas.
 */

import type { Server as HttpServer } from 'node:http';

import { WebSocketServer, type WebSocket } from 'ws';

import { CHANNEL_PATH, MAX_FRAME_BYTES } from '@mastommind/engine';

import type { ChannelIO } from './channel-io.js';

/** L'origine d'un client. Derrière un proxy, l'en-tête de transfert. */
function originOf(headers: Record<string, unknown>, fallback: string): string {
  const forwarded = headers['x-forwarded-for'];
  const first =
    typeof forwarded === 'string'
      ? forwarded.split(',')[0]
      : Array.isArray(forwarded)
        ? String(forwarded[0])
        : undefined;
  return (first ?? fallback).trim();
}

/**
 * Ouvre le canal natif sur le serveur donné.
 *
 * `noServer` plutôt qu'un port à soi : Socket.IO occupe déjà le même serveur
 * HTTP, et deux écouteurs sur la même bascule de protocole se marcheraient
 * dessus. On n'accepte donc la bascule que sur notre chemin — celui de
 * `CHANNEL_PATH`, qui ne se configure pas.
 */
export function mountChannel(
  httpServer: HttpServer,
  io: ChannelIO,
  options: { maxPayload?: number } = {},
): void {
  const wss = new WebSocketServer({
    noServer: true,
    // Même plafond que le cadrage : refuser au niveau du socket évite de
    // reconstituer en mémoire un message qu'on jetterait ensuite.
    maxPayload: options.maxPayload ?? MAX_FRAME_BYTES,
  });

  httpServer.on('upgrade', (request, socket, head) => {
    const url = request.url ?? '';
    // Ne rien répondre aux autres chemins : Socket.IO écoute le sien, et une
    // réponse de notre part le priverait de sa connexion.
    if (!url.startsWith(CHANNEL_PATH)) return;
    wss.handleUpgrade(request, socket, head, (client) => {
      const headers = request.headers as unknown as Record<string, unknown>;
      attach(io, client, originOf(headers, request.socket.remoteAddress ?? ''), headers);
    });
  });
}

function attach(
  io: ChannelIO,
  client: WebSocket,
  origin: string,
  headers: Record<string, unknown>,
): void {
  const session = io.attach(
    {
      send: (data) => {
        // Une socket qui se ferme pendant qu'on lui parle n'est pas une erreur.
        if (client.readyState === client.OPEN) client.send(data);
      },
      close: () => {
        client.close();
      },
    },
    origin,
    headers,
  );

  client.on('message', (raw: unknown) => {
    try {
      session.receive(String(raw));
    } catch (error) {
      console.error('Message mal traité', error);
    }
  });

  client.on('close', () => {
    try {
      session.close();
    } catch (error) {
      console.error('Fermeture mal refermée', error);
    }
  });

  client.on('error', (error: Error) => {
    console.error('Canal en erreur', error.message);
  });
}
