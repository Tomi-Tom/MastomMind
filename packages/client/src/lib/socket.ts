/**
 * La connexion, et le seul endroit du client qui parle au serveur.
 *
 * Un seul transport : le canal WebSocket natif. En production, il vise le
 * Durable Object (`VITE_CHANNEL_URL`, posée au build par `vercel.json`) ; en
 * développement, la page elle-même, dont Vite relaie `/ws` jusqu'au salon
 * local — rien à configurer.
 */

import {
  Channel,
  CHANNEL_PATH,
  type ClientToServerEvents,
  type SocketLike,
} from '@mastommind/engine';

/**
 * L'adresse du salon. **Seule l'adresse se configure ; le chemin, jamais** :
 * il vient de `CHANNEL_PATH`, en un exemplaire unique partagé par les deux
 * bouts.
 */
const CHANNEL_URL = ((import.meta.env.VITE_CHANNEL_URL ?? '') as string).trim();

/** Adapte le `WebSocket` du navigateur à ce que le canal attend. */
function adapt(url: string): SocketLike {
  const raw = new WebSocket(url);
  const like: SocketLike = {
    send: (data) => {
      raw.send(data);
    },
    close: () => {
      raw.close();
    },
    onopen: null,
    onclose: null,
    onmessage: null,
    onerror: null,
  };
  raw.onopen = () => like.onopen?.();
  raw.onclose = () => like.onclose?.();
  raw.onerror = () => like.onerror?.();
  raw.onmessage = (event: MessageEvent) => {
    like.onmessage?.({ data: String(event.data) });
  };
  return like;
}

/**
 * Le navigateur exige un schéma WebSocket : `https` devient `wss`.
 *
 * Et surtout : **une page servie en `https` impose `wss`, quoi que dise
 * l'adresse configurée.** Le navigateur refuse d'ouvrir un canal en clair
 * depuis une page sûre, et il le refuse à la construction : l'exception remonte
 * au montage et l'application ne s'affiche pas du tout — écran noir, sans un
 * mot. C'est ce qui s'est produit en production, `VITE_CHANNEL_URL` ayant été
 * posée en `http://` sur un hôte qui sert pourtant en `https`. Une variable
 * d'environnement mal écrite ne doit pas pouvoir éteindre le jeu.
 */
function absolute(base: string): string {
  const url = new URL(base);
  const pageSecurisee = globalThis.location?.protocol === 'https:';
  url.protocol = pageSecurisee || url.protocol === 'https:' ? 'wss:' : 'ws:';
  url.pathname = CHANNEL_PATH;
  return url.toString();
}

/** La connexion. */
export const socket = new Channel(() =>
  adapt(absolute(CHANNEL_URL === '' ? globalThis.location.origin : CHANNEL_URL)),
);

type Events = ClientToServerEvents;

/**
 * Émet un évènement et attend l'accusé du serveur ; rejette sur refus métier,
 * code machine compris (R120). Le canal tient déjà son délai de garde : un
 * accusé qui n'arrive jamais rejette aussi, et aucun bouton ne reste bloqué.
 */
export function request<E extends keyof Events, T>(
  event: E,
  payload: Parameters<Events[E]>[0],
): Promise<T> {
  return socket.request<T>(event, payload);
}
