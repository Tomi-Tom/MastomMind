/**
 * Contrat réseau entre le client et le serveur.
 *
 * Le moteur ne connaît que la partie ; tout ce qui touche à la table, au
 * transport et aux accusés de réception vit ici. Un seul fichier décrit les
 * deux sens de la conversation : impossible d'ajouter un évènement d'un côté
 * sans que l'autre cesse de compiler.
 *
 * Ce fichier vit dans le moteur plutôt que dans le serveur pour une raison
 * simple : le client en a besoin autant que lui, et c'est le seul paquet que
 * les deux partagent déjà. Le chemin du canal existe ainsi en un exemplaire
 * unique, et rien ne peut diverger entre `vercel.json`, `api/socket.ts` et le
 * proxy de développement.
 *
 * Règle absolue de ce contrat : **aucun message ne transporte l'état brut**.
 * Le serveur n'envoie que `viewFor(state, seat)` (R100, D15), et le code
 * cherché n'y figure pas tant que la manche n'est pas finie (R98).
 */

import type { BotLevel } from './bot.js';
import type { GameEvent, RoomOptions } from './types.js';
import type { GameView } from './views.js';

/**
 * Chemin du canal Socket.IO en hébergement classique.
 *
 * Valeur par défaut de Socket.IO : le client n'a rien à configurer, et le proxy
 * de développement de Vite la reprend telle quelle.
 */
export const SOCKET_PATH_STANDALONE = '/socket.io';

/**
 * Chemin du canal en hébergement par fonctions (Vercel).
 *
 * La plateforme ne route vers la fonction que les requêtes adressées à sa
 * propre route : le canal doit vivre dessous, sinon rien n'arrive. La valeur
 * est imposée par l'emplacement du fichier `api/socket.ts`.
 */
export const SOCKET_PATH_FUNCTIONS = '/api/socket';

/**
 * Chemin du canal WebSocket natif.
 *
 * **Constante, et rien d'autre.** Elle ne se déduit d'aucune variable
 * d'environnement, et aucune configuration d'hébergement ne peut la remplacer :
 * un jeu voisin s'est déjà fait écraser ce chemin par une variable de
 * `vercel.json`, et la production est tombée. La règle qui en sort : **une
 * adresse séparée signifie canal natif, et son chemin est le sien**. Le client
 * ne configure que l'*adresse* (`VITE_CHANNEL_URL`) ; le chemin vient d'ici,
 * des deux côtés, en un seul exemplaire.
 *
 * Distinct de celui de Socket.IO pour que les deux transports cohabitent le
 * temps de la bascule, sur le même serveur HTTP en développement.
 */
export const CHANNEL_PATH = '/ws';

/**
 * Chemin effectif du canal Socket.IO, déduit de l'environnement.
 *
 * On passe l'environnement en argument plutôt que de lire `process.env` : la
 * fonction reste utilisable depuis un bundle client, et testable sans toucher
 * aux variables du processus. Ne concerne **que** Socket.IO : `CHANNEL_PATH`
 * n'est pas négociable.
 */
export function socketPathFor(env: { VERCEL?: string | undefined }): string {
  return env.VERCEL ? SOCKET_PATH_FUNCTIONS : SOCKET_PATH_STANDALONE;
}

/** Une table compte exactement deux places (R1, D1). */
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 2;

/**
 * Délai de reconnexion, en millisecondes (R135, D17).
 *
 * Pendant ce délai l'état est gelé : aucune phase ne change, aucun essai n'est
 * perdu, et le code déjà soumis par l'adversaire n'est jamais révélé (R137).
 * Passé le délai, le match est perdu par forfait (R138) — sans quoi une table
 * resterait bloquée indéfiniment.
 */
export const RECONNECT_GRACE_MS = 60_000;

/**
 * Inactivité de l'adversaire au-delà de laquelle on peut **réclamer la manche**
 * (R73 bis, R81 bis).
 *
 * H6 tient toujours : aucune limite sur un coup. Mais quand l'un n'a plus rien
 * à faire — à court d'essais en simultané, codeur en alterné — et que l'autre
 * reste connecté sans proposer, la table restait figée pour toujours (audit,
 * P2-5 : simulé 3 h). Au bout de ce délai sans proposition adverse, celui qui
 * attend peut réclamer.
 */
export const CLAIM_IDLE_MS = 120_000;

/**
 * Délai laissé à l'adversaire une fois la manche réclamée. Il voit le compte à
 * rebours dans `RoomView.deadlines` ; une proposition l'annule, son absence
 * donne la manche à celui qui l'a réclamée.
 */
export const CLAIM_GRACE_MS = 60_000;

/**
 * Battement de cœur du canal natif.
 *
 * Le client envoie un `ping` toutes les `HEARTBEAT_MS`. Un réseau qui tombe
 * sans fermer la connexion (portable en veille, Wi-Fi perdu) restait invisible :
 * le joueur était cru présent, et le serveur composait à sa place au bout de
 * 60 s (audit, D4). Désormais :
 *
 *  - le client ferme lui-même une connexion restée muette `CLIENT_SILENCE_MS`,
 *    et se reconnecte ;
 *  - le serveur ferme un client **qui a déjà battu** et se tait
 *    `SERVER_SILENCE_MS` : le joueur passe absent, la table gèle (R135).
 *
 * Compatible dans les deux sens : l'ancien Worker répond à `ping` par « Demande
 * inconnue », ce qui suffit à prouver qu'il vit ; et un ancien client, qui ne
 * bat pas, n'est jamais fermé pour son silence.
 */
export const HEARTBEAT_MS = 15_000;
export const CLIENT_SILENCE_MS = 35_000;
export const SERVER_SILENCE_MS = 35_000;

/** Réponse d'un accusé de réception : soit la donnée, soit un message d'erreur. */
export type Ack<T> = { ok: true; data: T } | { ok: false; error: string; code?: string };

export type RoomStatus = 'lobby' | 'playing' | 'finished';

/** Ce que la table sait d'un joueur, et qui peut être diffusé à tous. */
export interface PlayerInfo {
  /** Identifiant public. Le jeton de reconnexion, lui, ne sort jamais. */
  id: string;
  name: string;
  /** Siège : `0` ou `1`, l'identité du joueur pour le moteur (R2). */
  seat: number;
  connected: boolean;
  isHost: boolean;
  /** Place tenue par un robot en titre, installé par l'hôte. */
  isBot: boolean;
  /** Robot qui joue temporairement à la place d'un joueur déconnecté. */
  standIn: boolean;
  /** Niveau du robot (`isBot`), `null` ou absent pour un humain. */
  botLevel?: BotLevel | null;
  /**
   * Horodatage serveur de fin du délai de reconnexion, `null` si le joueur est
   * présent. Le client s'en sert pour afficher le compte à rebours d'absence.
   */
  disconnectedUntil: number | null;
}

export interface RoomView {
  code: string;
  status: RoomStatus;
  /**
   * Options de la partie. Modifiables par l'hôte tant qu'on est au salon,
   * figées pour tout le match ensuite (R13, R14, D21).
   */
  options: RoomOptions;
  hostId: string;
  minPlayers: number;
  maxPlayers: number;
  players: PlayerInfo[];
  reconnectGraceMs: number;
  /**
   * Échéance de l'action attendue de chaque siège, dans l'horloge du serveur,
   * ou `null` si ce siège n'a rien à jouer. À comparer à `SyncPayload.serverNow`
   * et jamais à l'horloge du navigateur.
   *
   * Le serveur tient déjà ces minuteries pour reprendre la main sur un joueur
   * absent : sans ce champ, il les tiendrait en secret et le joueur verrait son
   * tour lui passer sous le nez sans le moindre avertissement.
   */
  deadlines: (number | null)[];
  /** Durée pleine de la minuterie courante, pour dessiner une barre qui se vide. */
  deadlineDurationMs: number | null;
  /**
   * **Indexé par siège** (et non par l'ordre de `players`) : instant serveur à
   * partir duquel ce siège peut réclamer la manche (`game:claim`), ou `null`
   * s'il n'a rien à réclamer. Le bouton « Réclamer la manche » s'affiche quand
   * `serverNow` l'a dépassé et que `claimedBy` est `null` (R73 bis, R81 bis).
   */
  claimableAt?: (number | null)[];
  /**
   * Siège qui a réclamé la manche, `null` sinon. L'adversaire a alors une
   * échéance dans `deadlines` : « Tom attend votre proposition ».
   */
  claimedBy?: number | null;
  /**
   * **Indexé par siège** : ce siège n'a pas composé à temps, et le code de la
   * manche (ou du temps) en cours a été tiré par le serveur (R54 bis). Le joueur
   * l'apprend aussi par un avis `AUTO_CODE` ; ce champ le lui redit après un
   * rechargement.
   */
  autoCoded?: boolean[];
}

/**
 * Charge utile de `sync`, unique message d'état du serveur vers le client.
 *
 * `game` est déjà filtré pour le destinataire : c'est une `GameView`, jamais un
 * `GameState`. `events` est filtré par le serveur de la même façon (R127).
 *
 * `serverNow` est la référence de temps : les échéances sont exprimées dans
 * l'horloge du serveur, et le client n'a aucune raison d'avoir la même. En
 * comparant à `serverNow` plutôt qu'à son propre `Date.now()`, il affiche un
 * compte à rebours juste même si sa machine est décalée de plusieurs minutes.
 * C'est aussi le rappel que l'arbitrage du temps appartient au serveur seul
 * (R75, R146, D8).
 */
export interface SyncPayload {
  room: RoomView;
  /** Vue du destinataire sur la partie, `null` tant qu'aucune partie ne court. */
  game: GameView | null;
  /** Évènements produits par la dernière action : le client les anime. */
  events: GameEvent[];
  serverNow: number;
}

export interface NoticePayload {
  message: string;
  tone: 'info' | 'error';
  /** Code machine quand l'avis vient d'une action refusée (R120). */
  code?: string;
}

/** Ce qu'un client reçoit en entrant à une table : sa place et son jeton. */
export interface JoinResult {
  code: string;
  playerId: string;
  /** Secret de reconnexion. Ne doit jamais transiter vers un autre joueur. */
  token: string;
}

export interface ClientToServerEvents {
  'room:create': (
    payload: { name: string; options?: unknown },
    ack: (result: Ack<JoinResult>) => void,
  ) => void;
  'room:join': (
    payload: { code: string; name: string; token?: string },
    ack: (result: Ack<JoinResult>) => void,
  ) => void;
  'room:seat': (payload: { seat: number }, ack: (result: Ack<null>) => void) => void;
  /** `level` facultatif : `DEFAULT_BOT_LEVEL` sinon. */
  'room:add-bot': (
    payload: { seat: number; level?: BotLevel },
    ack: (result: Ack<null>) => void,
  ) => void;
  /** Change le niveau du robot, au salon et par l'hôte seul. */
  'room:bot-level': (
    payload: { level: BotLevel; seat?: number },
    ack: (result: Ack<null>) => void,
  ) => void;
  'room:remove-bot': (payload: { seat: number }, ack: (result: Ack<null>) => void) => void;
  /** Options brutes : le serveur les passe par `sanitizeOptions` (R20). */
  'room:options': (payload: { options: unknown }, ack: (result: Ack<null>) => void) => void;
  'room:start': (payload: Record<string, never>, ack: (result: Ack<null>) => void) => void;
  'room:rematch': (payload: Record<string, never>, ack: (result: Ack<null>) => void) => void;
  'room:leave': (payload: Record<string, never>, ack: (result: Ack<null>) => void) => void;
  /** Composer son code. Le serveur ne le rediffuse jamais tel quel (R124). */
  'game:submit-code': (payload: { code: number[] }, ack: (result: Ack<null>) => void) => void;
  /** Proposer. Le serveur estampille l'ordre d'arrivée : c'est lui qui arbitre (R75, R76). */
  'game:guess': (payload: { guess: number[] }, ack: (result: Ack<null>) => void) => void;
  /** Enchaîner sur la manche suivante (R97). */
  'game:ready': (payload: Record<string, never>, ack: (result: Ack<null>) => void) => void;
  /** Réclamer la manche à un adversaire inactif (R73 bis, R81 bis). */
  'game:claim': (payload: Record<string, never>, ack: (result: Ack<null>) => void) => void;
  /**
   * Battement de cœur (`HEARTBEAT_MS`). Répondu par la façade du canal natif
   * elle-même, sans toucher au jeu.
   */
  ping: (payload: Record<string, never>, ack: (result: Ack<null>) => void) => void;
  /** Abandon explicite : même effet qu'un délai dépassé (R140). */
  'game:resign': (payload: Record<string, never>, ack: (result: Ack<null>) => void) => void;
}

export interface ServerToClientEvents {
  sync: (payload: SyncPayload) => void;
  notice: (payload: NoticePayload) => void;
}
