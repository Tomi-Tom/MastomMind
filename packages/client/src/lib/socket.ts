/**
 * La connexion, et le seul endroit du client qui parle au serveur.
 *
 * Deux transports peuvent la servir, et l'application n'en sait rien :
 *
 * - **Socket.IO**, historique, quand le serveur est une fonction ou un
 *   processus Node ;
 * - le **canal WebSocket natif**, quand une adresse séparée est donnée : c'est
 *   celle du Durable Object, où aucune connexion n'est bornée dans le temps.
 *
 * Les deux offrent la même surface — `on`, `off`, `connected`, et `request` —
 * ce qui permet de basculer sans toucher un écran.
 */

import { io, type Socket } from 'socket.io-client';

import {
  Channel,
  CHANNEL_PATH,
  SOCKET_PATH_FUNCTIONS,
  SOCKET_PATH_STANDALONE,
  type Ack,
  type ClientToServerEvents,
  type ServerToClientEvents,
  type SocketLike,
} from '@mastommind/engine';

export type MastomSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

/**
 * L'adresse du canal natif, si elle doit remplacer Socket.IO.
 *
 * Vide, rien ne change. Renseignée, on vise un Durable Object : une seule
 * instance pour tout le monde, et aucun plafond de durée.
 *
 * **Seule l'adresse se configure ; le chemin, jamais.** Il vient de
 * `CHANNEL_PATH`, en un exemplaire unique partagé par les deux bouts. Un jeu
 * voisin s'est fait écraser ce chemin par une variable de `vercel.json` et la
 * production est tombée : une adresse séparée signifie canal natif, et son
 * chemin est le sien.
 */
const CHANNEL_URL = (import.meta.env.VITE_CHANNEL_URL ?? '') as string;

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

const native = CHANNEL_URL === '' ? null : new Channel(() => adapt(absolute(CHANNEL_URL)));

/**
 * Chemin du canal Socket.IO.
 *
 * En développement, Vite relaie `/socket.io` vers le serveur local, et un
 * hébergement classique sert le client depuis la même origine : la valeur par
 * défaut du protocole convient. Un hébergement par fonctions impose au
 * contraire de vivre sous la route de la fonction, d'où la variable de build.
 */
function socketPath(): string {
  return import.meta.env.VITE_SOCKET_PATH === SOCKET_PATH_FUNCTIONS
    ? SOCKET_PATH_FUNCTIONS
    : SOCKET_PATH_STANDALONE;
}

// Sans barre finale, l'adresse reste exactement celle de la route hébergée ; et
// `websocket` seul, car le repli en long-polling ne survit pas à un hébergement
// sans état partagé entre deux requêtes.
const legacy: MastomSocket | null =
  native === null
    ? io({
        path: socketPath(),
        addTrailingSlash: false,
        autoConnect: true,
        transports: ['websocket'],
      })
    : null;

/** La connexion, quel que soit le transport qui la porte. */
export const socket = (native ?? legacy) as unknown as MastomSocket;

type Events = ClientToServerEvents;

/** Au-delà, on considère que le serveur ne répondra plus. */
export const ACK_TIMEOUT_MS = 8_000;

/**
 * Émet un évènement et attend l'accusé du serveur ; rejette sur refus métier.
 *
 * Un accusé qui n'arrive jamais — serveur arrêté, réseau coupé — doit rejeter
 * lui aussi, sinon un bouton reste bloqué sans que rien ne l'explique.
 */
export function request<E extends keyof Events, T>(
  event: E,
  payload: Parameters<Events[E]>[0],
): Promise<T> {
  // Le canal natif tient déjà son propre délai de garde et sa corrélation : il
  // n'y a rien à refaire ici, seulement à lui passer la demande.
  if (native !== null) return native.request<T>(event, payload);

  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Le serveur ne répond pas')), ACK_TIMEOUT_MS);
    // La liaison au receveur est indispensable : `emit` lit `this._opts`, et une
    // méthode détachée de sa socket échoue sur chaque appel.
    const channel = legacy as MastomSocket;
    const emit = channel.emit.bind(channel) as (
      name: E,
      data: unknown,
      ack: (result: Ack<T>) => void,
    ) => void;
    emit(event, payload, (result) => {
      clearTimeout(timer);
      if (result.ok) {
        resolve(result.data);
        return;
      }
      // Le code machine du refus (R120) voyage avec l'erreur, comme sur le
      // canal natif : « trop tôt » ne se dit pas comme « déjà réclamée ».
      const error: Error & { code?: string } = new Error(result.error);
      if (result.code !== undefined) error.code = result.code;
      reject(error);
    });
  });
}
