/**
 * Gestion des tables en mémoire.
 *
 * Le serveur est l'unique autorité : il détient le `GameState` complet — codes
 * secrets compris — et n'envoie à chaque siège que `viewFor(state, seat)`
 * (R100, D15). Aucun autre chemin de sortie n'existe : c'est la seule chose à
 * auditer pour être sûr qu'un code ne part jamais vers celui qui doit le
 * deviner (R98).
 *
 * Rien ici ne réimplémente une règle. La légalité d'un coup, le marquage, la
 * fin d'une manche et la fin d'un match appartiennent au moteur ; le serveur ne
 * décide que de ce que le moteur ignore volontairement (R134) : qui est assis
 * où, qui a le droit de régler les options, ce que fait le temps qui passe, et
 * ce qu'on fait d'un joueur qui disparaît.
 */

import { randomInt, randomUUID } from 'node:crypto';

import {
  ALL_SEATS,
  applyAction,
  botThinkMs,
  chooseAction,
  CLAIM_GRACE_MS,
  CLAIM_IDLE_MS,
  claimableBy,
  claimRound,
  createGame,
  DEFAULT_BOT_LEVEL,
  forfeit,
  IllegalActionError,
  isBotLevel,
  MAX_PLAYERS,
  MIN_PLAYERS,
  narrationMs,
  opponentOf,
  randomCode,
  RECONNECT_GRACE_MS,
  roundStartedEvent,
  sanitizeOptions,
  viewFor,
  type Action,
  type BotLevel,
  type BotMemory,
  type GameEvent,
  type GameState,
  type GameView,
  type JoinResult,
  type PlayerInfo,
  type Rng,
  type RoomOptions,
  type RoomStatus,
  type RoomView,
  type SyncPayload,
} from '@mastommind/engine';

/* ------------------------------------------------------------------ */
/* Minuteries                                                          */
/* ------------------------------------------------------------------ */

/**
 * Temps laissé pour composer un code (R54).
 *
 * À l'expiration, le serveur **tire un code au hasard** pour le retardataire
 * plutôt que de laisser la table figée : en simultané, l'adversaire attend
 * derrière et n'a rien fait pour mériter cette attente.
 */
export const COMPOSE_TIMEOUT_MS = 60_000;

/**
 * Temps laissé pour demander la manche suivante (R97).
 *
 * L'enchaînement veut deux `ready` (D16) ; sans échéance, un joueur qui va
 * chercher un café bloque le match pour toujours. Le serveur finit par envoyer
 * le `ready` manquant.
 */
export const READY_TIMEOUT_MS = 60_000;

/**
 * Délai de reconnexion (R135, D17). Valeur du contrat partagé, pas une
 * constante locale : le client affiche le même compte à rebours (RoomView).
 *
 * Pendant ce délai, la table est **gelée** : aucune échéance ne court, aucun
 * essai n'est perdu, aucun code n'est révélé (R137). Passé le délai, le siège
 * absent perd le match par forfait (R138) — la manche en cours est annulée et
 * le score reste tel quel (D10).
 */
export const DISCONNECT_GRACE_MS = RECONNECT_GRACE_MS;

/** Une table que plus personne ne regarde est recyclée au bout de ce délai. */
export const EMPTY_ROOM_TTL_MS = 15 * 60_000;

/* ------------------------------------------------------------------ */
/* Garde-fous                                                          */
/* ------------------------------------------------------------------ */

/** Garde-fou global : au-delà, le serveur refuse d'ouvrir des tables. */
const MAX_ROOMS = 500;
/**
 * Quotas par origine, volontairement généreux : des amis derrière la même
 * connexion (un foyer, un bureau, un réseau mobile) partagent une seule
 * adresse. Il s'agit de couper une boucle emballée, pas de rationner l'usage.
 */
const MAX_ROOMS_PER_ORIGIN = 20;
const MAX_ROOMS_PER_ORIGIN_PER_MINUTE = 30;
const MAX_JOINS_PER_ORIGIN_PER_MINUTE = 60;
const RATE_WINDOW_MS = 60_000;

/** Longueur maximale acceptée pour un tableau reçu du réseau, avant analyse. */
const MAX_SEQUENCE_LENGTH = 64;


/** Noms de robots, dans l'ordre où ils s'installent. */
const BOT_NAMES = ['Caramel', 'Éclair', 'Tempête', 'Bijou'];

/** Alphabet sans caractères confondables : ni O/0, ni I/1. */
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const CODE_LENGTH = 4;
const MAX_NAME_LENGTH = 16;

/**
 * Aléa adossé au générateur cryptographique de Node.
 *
 * Il ne sert qu'aux arbitrages du serveur : premier codeur (via `createGame`),
 * code tiré pour un retardataire, proposition jouée d'office, choix du robot.
 * Jamais à fabriquer un code à la place d'un joueur présent (R145).
 */
const rng: Rng = { nextInt: (maxExclusive: number) => randomInt(0, maxExclusive) };

/**
 * Réflexion forcée du robot, pour les tests et les scénarios de bout en bout.
 *
 * Sans cette variable, le robot réfléchit comme un humain : de 8 à 40 s par
 * essai selon ce qui reste à trouver (`botThinkMs`), après le temps que l'écran
 * met à raconter le coup précédent (`narrationMs`). Il jouait toutes les 0,7 s
 * et cassait un code 4 × 6 en 4 s (audit, P1-2). Lue à chaque appel plutôt
 * qu'au chargement du module : un scénario doit pouvoir accélérer les robots
 * sans avoir à ordonner ses imports.
 */
function forcedBotDelayMs(): number | null {
  const raw = process.env.MASTOMMIND_BOT_DELAY_MS;
  if (raw === undefined || raw === '') return null;
  const base = Number(raw);
  if (!Number.isFinite(base) || base < 0) return null;
  return Math.round(base * (0.8 + Math.random() * 0.4));
}

/**
 * Minuterie qui ne maintient pas le processus en vie à elle seule.
 *
 * Un serveur qui tourne a mieux à faire pour rester éveillé (son écoute HTTP) ;
 * un test qui a fini n'a aucune raison d'attendre soixante secondes.
 */
function later(run: () => void, delay: number): NodeJS.Timeout {
  const timer = setTimeout(run, delay);
  timer.unref?.();
  return timer;
}

/* ------------------------------------------------------------------ */
/* Modèle interne                                                      */
/* ------------------------------------------------------------------ */

/** Ce que la table attend d'un siège ici et maintenant. */
type Waiting = 'compose' | 'guess' | 'ready';

/**
 * Aucune échéance sur `'guess'` (H6) : la réflexion est le jeu — un compte à
 * rebours sur un coup la punirait. `compose` et `ready` gardent la leur — ce
 * ne sont pas des coups, et une table ne doit pas rester figée pour autant.
 */
const TIMEOUT_OF: Partial<Record<Waiting, number>> = {
  compose: COMPOSE_TIMEOUT_MS,
  ready: READY_TIMEOUT_MS,
};

interface ServerPlayer {
  /** Identifiant public, diffusé dans `RoomView`. */
  id: string;
  /** Jeton secret de reconnexion, jamais diffusé aux autres joueurs. */
  token: string;
  name: string;
  /** Siège : `0` ou `1`, l'identité du joueur pour le moteur (R2). */
  seat: number;
  socketId: string | null;
  isBot: boolean;
  /** Échéance du délai de reconnexion, `null` si le joueur est présent (R135). */
  disconnectedUntil: number | null;
  graceTimer: NodeJS.Timeout | null;
  /** Minuterie de l'action attendue de ce siège, et son échéance. */
  actionTimer: NodeJS.Timeout | null;
  actionDeadline: number | null;
  /** Durée pleine de la minuterie en cours, pour que le client dessine une barre. */
  actionDuration: number | null;
  /**
   * Signature de l'attente en cours : tant qu'elle ne change pas, le compte à
   * rebours **continue** au lieu de repartir. Sans cela, l'adversaire qui joue
   * en simultané remettrait mon horloge à zéro à chaque coup.
   */
  actionKey: string | null;
  /**
   * Temps restant, mémorisé quand la minuterie est éteinte, pour être rendu tel
   * quel au réarmement. `null` quand l'attente est neuve — et surtout pas `0`,
   * qui veut dire « échéance atteinte » et doit déclencher tout de suite.
   */
  actionLeft: number | null;
  botTimer: NodeJS.Timeout | null;
  /** Niveau du robot, `null` pour un humain. */
  botLevel: BotLevel | null;
  /**
   * Rendez-vous du robot : la signature de l'attente pour laquelle il réfléchit,
   * l'instant où il jouera, et le temps restant si la table a gelé.
   *
   * Tant que la signature ne change pas, la réflexion **continue** : jadis,
   * chaque coup de l'humain réarmait le robot, et un humain qui proposait
   * toutes les 0,5 s ne lui laissait qu'un essai en 7 s (audit, P1-2).
   */
  botKey: string | null;
  botDue: number | null;
  botLeft: number | null;
  /**
   * Mémoire du robot : l'ensemble des codes encore compatibles. Le moteur la
   * rend explicitement pour que le serveur puisse la ranger ici plutôt que de
   * refiltrer 262 144 codes à chaque coup.
   */
  botMemory: BotMemory | null;
}

interface Room {
  code: string;
  hostId: string;
  status: RoomStatus;
  options: RoomOptions;
  players: ServerPlayer[];
  game: GameState | null;
  /** Origine de la création, pour le bridage. */
  origin: string;
  emptySince: number | null;
  /** Manche réclamable ou réclamée (R73 bis, R81 bis), `null` sinon. */
  claim: Claim | null;
  /** Sièges dont le code du temps en cours a été tiré par le serveur (R54 bis). */
  autoCoded: { key: string; seats: number[] } | null;
}

/**
 * Une manche qui dépend d'un seul joueur, l'autre n'ayant plus rien à faire.
 *
 * `key` résume l'avancée de la manche : la moindre proposition la change, et
 * remet à zéro l'attente. Ni rangée ni restaurée : une table relue est gelée,
 * et le gel efface toute réclamation — on recompte les deux minutes au retour.
 */
interface Claim {
  key: string;
  /** Celui qui attend, et peut réclamer. */
  claimant: number;
  /** Celui dont tout dépend. */
  idle: number;
  /** Début de l'attente, horloge serveur. */
  since: number;
  /** Échéance laissée à `idle` une fois la manche réclamée, `null` avant. */
  deadline: number | null;
  timer: NodeJS.Timeout | null;
}

export interface Emitter {
  toSocket(socketId: string, payload: SyncPayload): void;
  notice(socketId: string, message: string, tone: 'info' | 'error', code?: string): void;
}

/* ------------------------------------------------------------------ */
/* Persistance                                                         */
/* ------------------------------------------------------------------ */

/**
 * Version du format rangé.
 *
 * Un instantané d'une autre version est **ignoré** plutôt que deviné : mieux
 * vaut repartir de tables vides qu'exhumer un état dont on ne sait plus la
 * forme — ici, ce sont des codes secrets qu'on manipulerait à l'aveugle.
 */
export const SNAPSHOT_VERSION = 1;

/** Les seuls états de table qu'une relecture accepte. */
const STATUSES: readonly RoomStatus[] = ['lobby', 'playing', 'finished'];

/**
 * Fenêtre de regroupement des écritures.
 *
 * Une manche produit des dizaines de diffusions ; ranger à chaque fois, c'est
 * payer le stockage pour rien. On regroupe, et la seule chose qu'on risque à
 * perdre, ce sont les quelques centaines de millisecondes qui précèdent un
 * arrêt brutal — soit, au pire, une proposition à rejouer.
 */
export const PERSIST_DEBOUNCE_MS = 500;

/** Un joueur tel qu'il est rangé : ni socket, ni minuterie, ni mémoire de robot. */
export interface StoredPlayer {
  id: string;
  token: string;
  name: string;
  seat: number;
  isBot: boolean;
  /** Niveau du robot ; absent des instantanés d'avant les niveaux. */
  botLevel?: BotLevel | null;
  /**
   * L'attente en cours et le temps qu'il lui restait. Sans eux, un joueur
   * retrouverait son compte à rebours au maximum après chaque redéploiement —
   * une façon discrète de gagner du temps en faisant tomber le serveur.
   */
  actionKey: string | null;
  actionLeft: number | null;
}

export interface StoredRoom {
  code: string;
  hostId: string;
  status: RoomStatus;
  options: RoomOptions;
  origin: string;
  players: StoredPlayer[];
  game: GameState | null;
}

/**
 * Tout ce qu'il faut pour retrouver les tables après un redémarrage.
 *
 * **Il contient les codes secrets**, puisqu'il contient le `GameState` : c'est
 * de l'état serveur au même titre que lui, et il obéit à la même règle. Il ne
 * part que vers le magasin, et aucun chemin ne le rapproche d'un client —
 * `broadcast` reste le seul endroit qui parle de la partie, et il ne connaît
 * que `viewFor` (R100, D15).
 */
export interface RoomsSnapshot {
  version: number;
  savedAt: number;
  rooms: StoredRoom[];
}

/**
 * Où ranger l'instantané.
 *
 * `save` ne rend rien et n'est jamais attendu : chez l'hôte, l'écriture est
 * asynchrone (le stockage d'un Durable Object), et un joueur n'a pas à attendre
 * le disque pour recevoir sa réponse. Le gestionnaire reste ainsi synchrone
 * d'un bout à l'autre, ce qui évite de rendre `submitCode` asynchrone et
 * d'ouvrir, au passage, une fenêtre où deux actions se croisent.
 */
export interface RoomStore {
  save(snapshot: RoomsSnapshot): void;
}

/** Une valeur qui a la forme d'un instantané, ou `null` si l'on n'en veut pas. */
function readSnapshot(raw: unknown): RoomsSnapshot | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const candidate = raw as Partial<RoomsSnapshot>;
  if (candidate.version !== SNAPSHOT_VERSION) return null;
  if (!Array.isArray(candidate.rooms)) return null;
  const rooms = candidate.rooms.filter(
    (room: unknown): room is StoredRoom =>
      typeof room === 'object' &&
      room !== null &&
      typeof (room as StoredRoom).code === 'string' &&
      Array.isArray((room as StoredRoom).players),
  );
  return { version: SNAPSHOT_VERSION, savedAt: Number(candidate.savedAt) || 0, rooms };
}

/**
 * Erreur métier : le serveur la renvoie telle quelle dans l'accusé.
 *
 * `code` reprend le code machine du moteur quand l'erreur en vient (R120) :
 * le client affiche un message utile sans analyser du texte.
 */
export class RoomError extends Error {
  readonly code: string | undefined;

  constructor(message: string, code?: string) {
    super(message);
    this.name = 'RoomError';
    this.code = code;
  }
}

/* ------------------------------------------------------------------ */
/* Assainissement des entrées réseau                                   */
/* ------------------------------------------------------------------ */

export function sanitizeName(raw: unknown): string {
  if (typeof raw !== 'string') throw new RoomError('Pseudo invalide');
  const name = raw.trim().replace(/\s+/g, ' ').slice(0, MAX_NAME_LENGTH);
  if (name.length === 0) throw new RoomError('Il faut un pseudo');
  return name;
}

export function sanitizeCode(raw: unknown): string {
  if (typeof raw !== 'string') throw new RoomError('Code invalide');
  const code = raw.trim().toUpperCase();
  if (code.length !== CODE_LENGTH) throw new RoomError('Code invalide');
  return code;
}

/** Siège reçu du réseau : `0` ou `1`, rien d'autre (R2). */
export function sanitizeSeat(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < 0 || raw >= MAX_PLAYERS) {
    throw new RoomError('Siège invalide', 'BAD_SEAT');
  }
  return raw;
}

/** Niveau de robot reçu du réseau (`BOT_LEVELS`). */
export function sanitizeBotLevel(raw: unknown): BotLevel {
  if (!isBotLevel(raw)) throw new RoomError('Niveau de robot inconnu', 'BAD_BOT_LEVEL');
  return raw;
}

/**
 * Suite de couleurs reçue du réseau.
 *
 * On ne vérifie ici que ce que le type impose — un tableau de nombres entiers,
 * de taille plausible — et **rien de plus** : la longueur attendue, le domaine
 * des couleurs et l'interdiction des doublons appartiennent au moteur, qui les
 * refuse avec son propre code machine (R110, R111, R112). Recopier ces règles
 * ici, c'est se condamner à les faire diverger.
 */
export function sanitizeSequence(raw: unknown, label: string): number[] {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_SEQUENCE_LENGTH) {
    throw new RoomError(`${label} invalide`, 'BAD_LENGTH');
  }
  const items: readonly unknown[] = raw;
  const clean: number[] = [];
  for (const value of items) {
    if (typeof value !== 'number' || !Number.isInteger(value)) {
      throw new RoomError(`${label} : couleur invalide`, 'BAD_COLOUR');
    }
    clean.push(value);
  }
  return clean;
}

/**
 * Options normalisées par le moteur (R20).
 *
 * `sanitizeOptions` ne lève jamais : elle retombe sur les défauts et fait
 * respecter la cohérence « sans doublon, au moins autant de couleurs que de
 * colonnes » (R18, R19). Le serveur ne recopie pas cette règle, il l'appelle.
 */
export function safeOptions(raw: unknown): RoomOptions {
  return sanitizeOptions(raw);
}

/* ------------------------------------------------------------------ */
/* Filtrage des événements                                             */
/* ------------------------------------------------------------------ */

/**
 * Événements visibles par un siège (R127, R133).
 *
 * Le seul événement qui transporte le contenu d'un coup est `guess-made`. Il
 * est visible par son auteur (R106) et par le propriétaire du code visé, car
 * la proposition porte sur un code qu'il connaît déjà (R105, D14). Tout autre
 * destinataire — il n'en existe pas à deux joueurs, mais le filtre ne repose
 * pas là-dessus — ne le reçoit pas.
 *
 * `round-over` porte les codes : il n'est émis qu'après leur révélation
 * (R101, R130), donc sans fuite. `code-submitted` ne porte que le siège (R124).
 */
export function eventsFor(seat: number, events: readonly GameEvent[]): GameEvent[] {
  return events.filter((event) => {
    if (event.type !== 'guess-made') return true;
    // La proposition du siège `s` porte sur le code composé par `1 - s` (R102).
    return event.seat === seat || opponentOf(event.seat) === seat;
  });
}

/** Ce que la vue d'un siège réclame de lui, dans l'ordre où il peut le jouer. */
function waitingFor(view: GameView): Waiting | null {
  if (view.canSubmitCode) return 'compose';
  if (view.canGuess) return 'guess';
  if (view.canReady) return 'ready';
  return null;
}

/**
 * Signature de l'attente en cours pour ce siège.
 *
 * Elle change dès que le siège a avancé — manche, temps, phase ou nombre
 * d'essais consommés — et jamais parce que l'adversaire a joué. C'est ce qui
 * rend le compte à rebours personnel.
 */
function waitingKey(view: GameView, waiting: Waiting): string {
  const used = view.attemptsUsed[view.seat] ?? 0;
  return [view.round, view.leg, view.phase, waiting, used].join(':');
}

/* ------------------------------------------------------------------ */
/* Gestionnaire de tables                                              */
/* ------------------------------------------------------------------ */

export class RoomManager {
  private readonly rooms = new Map<string, Room>();
  /** socketId -> table et joueur, pour retrouver le contexte sans le client. */
  private readonly sessions = new Map<string, { code: string; playerId: string }>();
  /** origine -> horodatages des tables créées, pour brider les rafales. */
  private readonly creations = new Map<string, number[]>();
  /** origine -> horodatages des tentatives d'entrée. */
  private readonly joins = new Map<string, number[]>();
  /** Écriture différée en attente, pour regrouper les rafales. */
  private persistTimer: NodeJS.Timeout | null = null;

  /**
   * Le magasin est **facultatif**. Sans lui, le gestionnaire se comporte
   * exactement comme avant : les tables vivent en mémoire et meurent avec le
   * processus. C'est le cas du serveur de développement et de tous les tests
   * qui ne parlent pas de persistance.
   */
  constructor(
    private readonly emitter: Emitter,
    private readonly store: RoomStore | null = null,
  ) {
    // `unref` est **optionnel** : il n'existe que dans Node. Dans un Worker,
    // `setInterval` rend un nombre, et l'appeler y lève une exception — au
    // constructeur, donc avant qu'aucune table n'existe. Le jeu entier ne
    // démarrerait pas. Même prudence que dans `later()` juste au-dessus.
    setInterval(() => this.sweep(), RATE_WINDOW_MS).unref?.();
  }

  // ── persistance ────────────────────────────────────────────────────────

  /**
   * L'état des tables, sous une forme qui se range et se relit.
   *
   * Ce qui n'y figure pas est ce qui n'a de sens que dans le processus courant :
   * les identifiants de socket (morts au redémarrage), les minuteries, et la
   * mémoire du robot — coûteuse à ranger et que le moteur sait reconstituer.
   */
  snapshot(): RoomsSnapshot {
    return {
      version: SNAPSHOT_VERSION,
      savedAt: Date.now(),
      rooms: [...this.rooms.values()].map((room) => ({
        code: room.code,
        hostId: room.hostId,
        status: room.status,
        options: room.options,
        origin: room.origin,
        game: room.game,
        players: room.players.map((player) => ({
          id: player.id,
          token: player.token,
          name: player.name,
          seat: player.seat,
          isBot: player.isBot,
          botLevel: player.botLevel,
          actionKey: player.actionKey,
          // Le temps restant se lit sur l'échéance quand la minuterie court.
          actionLeft:
            player.actionDeadline === null
              ? player.actionLeft
              : Math.max(0, player.actionDeadline - Date.now()),
        })),
      })),
    };
  }

  /**
   * Reconstruit les tables depuis un instantané, et rend leur nombre.
   *
   * À appeler **avant** d'accepter la moindre connexion : une table déjà
   * présente n'est jamais écrasée, un joueur vivant primant toujours sur une
   * copie sur disque.
   *
   * Tout le monde revient marqué absent, puisque plus aucun socket n'existe. Si
   * un match courait, chacun reçoit un délai de reconnexion **plein** (R135) :
   * c'est tout l'objet de la manœuvre. Un redéploiement ne doit pas se solder
   * par un forfait pour deux joueurs qui n'ont rien fait de mal — le temps de
   * se reconnecter, ils retrouvent leur siège, leur code et leur historique
   * (R136).
   */
  restore(raw: unknown): number {
    const snapshot = readSnapshot(raw);
    if (!snapshot) return 0;

    let restored = 0;
    for (const stored of snapshot.rooms) {
      if (this.rooms.has(stored.code)) continue;
      const room: Room = {
        code: stored.code,
        hostId: stored.hostId,
        // Ce qui vient du disque repasse par les mêmes filtres que ce qui vient
        // du réseau : un instantané écrit par une version précédente, ou tronqué
        // par un arrêt brutal, ne doit pas pouvoir installer une table dont le
        // moteur ne saurait que faire.
        status: STATUSES.includes(stored.status) ? stored.status : 'lobby',
        options: safeOptions(stored.options),
        players: stored.players.map((player) => ({
          ...this.blankPlayer(player.name, player.seat, null, player.isBot),
          botLevel: player.isBot
            ? isBotLevel(player.botLevel)
              ? player.botLevel
              : DEFAULT_BOT_LEVEL
            : null,
          id: player.id,
          token: player.token,
          actionKey: player.actionKey,
          actionLeft: player.actionLeft,
        })),
        game: stored.game,
        origin: stored.origin,
        // Vide jusqu'à ce que quelqu'un revienne : sans cela, une table
        // abandonnée avant l'arrêt ne serait plus jamais recyclée.
        emptySince: Date.now(),
        claim: null,
        autoCoded: null,
      };

      if (room.status === 'playing') {
        for (const player of room.players) {
          if (player.isBot) continue;
          player.disconnectedUntil = Date.now() + DISCONNECT_GRACE_MS;
          player.graceTimer = later(() => this.onGraceExpired(room, player), DISCONNECT_GRACE_MS);
        }
      }

      this.rooms.set(room.code, room);
      restored += 1;
    }
    return restored;
  }

  /** Range tout de suite ce qui attendait. */
  flush(): void {
    if (this.persistTimer !== null) clearTimeout(this.persistTimer);
    this.persistTimer = null;
    this.store?.save(this.snapshot());
  }

  /**
   * Programme une écriture. Sans magasin, ne fait rien — pas même une minuterie.
   */
  private persist(): void {
    if (!this.store || this.persistTimer !== null) return;
    this.persistTimer = later(() => {
      this.persistTimer = null;
      try {
        this.store?.save(this.snapshot());
      } catch (error) {
        // Un magasin en panne ne doit jamais faire tomber une partie en cours :
        // au pire, on perd la reprise après redémarrage.
        console.error('Rangement impossible :', error);
      }
    }, PERSIST_DEBOUNCE_MS);
  }

  // ── salon ──────────────────────────────────────────────────────────────

  createRoom(socketId: string, name: unknown, options: unknown, origin: string = socketId): JoinResult {
    // Le pseudo est validé avant d'inscrire quoi que ce soit : une demande
    // refusée ne doit laisser aucune trace.
    const player = sanitizeName(name);
    const sanitized = safeOptions(options);
    this.throttleCreation(origin);
    if (this.rooms.size >= MAX_ROOMS) {
      throw new RoomError('Trop de tables ouvertes, réessayez plus tard');
    }
    this.detach(socketId);

    const room: Room = {
      code: this.freshCode(),
      hostId: '',
      status: 'lobby',
      options: sanitized,
      players: [],
      game: null,
      origin,
      emptySince: null,
      claim: null,
      autoCoded: null,
    };
    const host = this.addPlayer(room, socketId, player);
    room.hostId = host.id;
    this.rooms.set(room.code, room);
    this.broadcast(room, []);
    return { code: room.code, playerId: host.id, token: host.token };
  }

  joinRoom(
    socketId: string,
    code: unknown,
    name: unknown,
    token?: string,
    origin: string = socketId,
  ): JoinResult {
    const wanted = sanitizeName(name);
    // Le bridage passe avant la recherche de la table : sinon, essayer des
    // codes au hasard ne coûterait rien et la force brute sur quatre lettres
    // deviendrait envisageable.
    this.throttleJoin(origin);
    const room = this.requireRoom(code);

    // Le jeton d'un robot n'ouvre rien : une place tenue par la machine n'est
    // pas une place à reprendre, elle se retire au salon.
    const existing =
      typeof token === 'string' && token.length > 0
        ? room.players.find((candidate) => !candidate.isBot && candidate.token === token)
        : undefined;
    this.detach(socketId, existing ? room : undefined);

    if (existing) {
      // Reconnexion : le siège, le code déjà soumis et l'historique sont
      // restitués tels quels (R136). Rien n'est rejoué, rien n'est perdu.
      if (existing.socketId && existing.socketId !== socketId) {
        this.emitter.notice(
          existing.socketId,
          'Votre place a été reprise sur un autre appareil',
          'error',
        );
        this.sessions.delete(existing.socketId);
      }
      const wasAway = existing.socketId === null;
      existing.socketId = socketId;
      existing.name = this.availableName(room, existing, wanted);
      room.emptySince = null;
      this.sessions.set(socketId, { code: room.code, playerId: existing.id });
      this.endGrace(existing);
      if (wasAway && room.status === 'playing') {
        this.noticeAll(room, `${existing.name} est de retour, la partie reprend`, 'info');
      }
      // Le retour dégèle la table : les échéances repartent avec le temps
      // qu'elles avaient au moment de la coupure.
      this.armTimers(room);
      this.broadcast(room, []);
      return { code: room.code, playerId: existing.id, token: existing.token };
    }

    if (room.status !== 'lobby') throw new RoomError('La partie a déjà commencé');
    if (room.players.length >= MAX_PLAYERS) throw new RoomError('Cette table est complète');
    const player = this.addPlayer(room, socketId, wanted);
    this.broadcast(room, []);
    return { code: room.code, playerId: player.id, token: player.token };
  }

  /**
   * Changement de place.
   *
   * À deux, « changer de place » ne peut vouloir dire qu'une chose : échanger
   * avec l'autre. Le siège compte, car en mode alterné il détermine qui compose
   * en premier lors du tirage initial.
   */
  setSeat(socketId: string, requested: unknown): void {
    const seat = sanitizeSeat(requested);
    const { room, player } = this.requireSession(socketId);
    if (room.status !== 'lobby') {
      throw new RoomError('Impossible de changer de place, la partie est en cours');
    }
    if (player.seat === seat) return;
    const other = room.players.find((candidate) => candidate.seat === seat);
    if (other) other.seat = player.seat;
    player.seat = seat;
    this.broadcast(room, []);
  }

  /**
   * Installe le robot, pour jouer seul contre la machine.
   *
   * Une table compte deux sièges : il n'y a donc jamais qu'un robot, et jamais
   * de table entièrement automatique.
   */
  addBot(socketId: string, requested?: unknown, level?: unknown): void {
    const { room, player } = this.requireSession(socketId);
    // Composer la table est une décision d'hôte : sans ce garde-fou, l'invité
    // peut retirer le robot juste avant le lancement et bloquer la partie.
    if (player.id !== room.hostId) throw new RoomError('Seul l’hôte gère le robot');
    if (room.status !== 'lobby') throw new RoomError('La partie est en cours');
    if (room.players.length >= MAX_PLAYERS) throw new RoomError('Cette table est complète');
    const seat = requested === undefined ? this.freeSeat(room) : sanitizeSeat(requested);
    if (room.players.some((candidate) => candidate.seat === seat)) {
      throw new RoomError('Cette place est déjà prise');
    }

    const taken = new Set(room.players.map((candidate) => candidate.name));
    const name = BOT_NAMES.find((candidate) => !taken.has(candidate)) ?? 'Robot';
    const bot = this.blankPlayer(name, seat, null, true);
    bot.botLevel = level === undefined ? DEFAULT_BOT_LEVEL : sanitizeBotLevel(level);
    room.players.push(bot);
    this.broadcast(room, []);
  }

  /** Change le niveau du robot, au salon et par l'hôte seul. */
  setBotLevel(socketId: string, level: unknown, requested?: unknown): void {
    const wanted = sanitizeBotLevel(level);
    const { room, player } = this.requireSession(socketId);
    if (player.id !== room.hostId) throw new RoomError('Seul l’hôte gère le robot');
    if (room.status !== 'lobby') throw new RoomError('La partie est en cours');
    const seat = requested === undefined ? null : sanitizeSeat(requested);
    const bot = room.players.find(
      (candidate) => candidate.isBot && (seat === null || candidate.seat === seat),
    );
    if (!bot) throw new RoomError('Aucun robot à cette place');
    bot.botLevel = wanted;
    this.broadcast(room, []);
  }

  removeBot(socketId: string, requested?: unknown): void {
    const { room, player } = this.requireSession(socketId);
    if (player.id !== room.hostId) throw new RoomError('Seul l’hôte gère le robot');
    if (room.status !== 'lobby') throw new RoomError('La partie est en cours');
    const seat = requested === undefined ? null : sanitizeSeat(requested);
    const bot = room.players.find(
      (candidate) => candidate.isBot && (seat === null || candidate.seat === seat),
    );
    if (!bot) throw new RoomError('Aucun robot à cette place');
    this.clearPlayerTimers(bot);
    room.players = room.players.filter((candidate) => candidate !== bot);
    this.broadcast(room, []);
  }

  /** Les options se règlent au salon, par l'hôte seul, et se figent au départ (R13, D21). */
  setOptions(socketId: string, options: unknown): void {
    const { room, player } = this.requireSession(socketId);
    if (player.id !== room.hostId) throw new RoomError('Seul l’hôte peut changer les options');
    if (room.status !== 'lobby') throw new RoomError('La partie est en cours');
    room.options = safeOptions(options);
    this.broadcast(room, []);
  }

  /** L'hôte lance la partie une fois les deux sièges occupés (R1). */
  startGame(socketId: string): void {
    const { room, player } = this.requireSession(socketId);
    if (player.id !== room.hostId) throw new RoomError('Seul l’hôte peut lancer la partie');
    if (room.status === 'playing') throw new RoomError('La partie est déjà lancée');
    if (room.players.length !== MIN_PLAYERS) {
      throw new RoomError('MastomMind se joue à deux : il manque un joueur');
    }

    // Dernier passage par le moteur avant de figer : même si les options ont été
    // posées au salon, c'est lui qui a le dernier mot (R20).
    const game = createGame({ options: room.options }, rng);
    room.game = game;
    room.options = game.options;
    room.status = 'playing';
    for (const each of room.players) this.resetPlayerGameState(each);
    // `createGame` n'est pas un coup et ne produit pas d'événement : c'est au
    // serveur d'ouvrir la manche auprès des clients (R125).
    this.afterGameChange(room, [roundStartedEvent(game)]);
  }

  /**
   * Ramène la table au salon après un match. On ne relance pas directement :
   * un joueur a pu partir entre-temps, et la table peut vouloir changer les
   * options avant la revanche (R13).
   */
  rematch(socketId: string): void {
    const { room, player } = this.requireSession(socketId);
    if (player.id !== room.hostId) throw new RoomError('Seul l’hôte peut lancer une revanche');
    if (room.status !== 'finished') throw new RoomError('Le match n’est pas terminé');
    room.game = null;
    room.status = 'lobby';
    for (const each of room.players) this.resetPlayerGameState(each);
    this.broadcast(room, []);
  }

  // ── jeu ────────────────────────────────────────────────────────────────

  /** Composer son code. Le serveur ne le rediffuse jamais tel quel (R124). */
  submitCode(socketId: string, code: unknown): void {
    const clean = sanitizeSequence(code, 'Code');
    const { room, player } = this.requireSession(socketId);
    this.runAction(room, player.seat, { type: 'submit-code', code: clean });
  }

  /**
   * Proposer.
   *
   * C'est ici que se règle R75 — les deux joueurs qui trouvent à la même
   * proposition numéro n. Le serveur applique les actions une par une, dans
   * l'ordre où elles lui arrivent : le premier arrivé fait basculer la manche,
   * et la proposition suivante tombe sur `WRONG_PHASE` (R72, R117, R146).
   * Aucun horodatage n'est nécessaire, l'ordre d'application *est* l'arbitrage.
   */
  guess(socketId: string, guess: unknown): void {
    const clean = sanitizeSequence(guess, 'Proposition');
    const { room, player } = this.requireSession(socketId);
    this.runAction(room, player.seat, { type: 'guess', guess: clean });
  }

  /**
   * Réclamer la manche (R73 bis, R81 bis).
   *
   * Permis à celui qui n'a plus rien à faire, quand l'adversaire n'a pas
   * proposé depuis `CLAIM_IDLE_MS`. L'adversaire reçoit alors une échéance de
   * `CLAIM_GRACE_MS` : une proposition l'annule, son absence donne la manche.
   * Aucun chrono sur un coup ordinaire pour autant (H6) : rien ne court tant
   * que personne ne réclame.
   */
  claim(socketId: string): void {
    const { room, player } = this.requireSession(socketId);
    if (!room.game || room.status !== 'playing') throw new RoomError('Aucune partie en cours');
    const claim = room.claim;
    if (!claim || claim.claimant !== player.seat) {
      throw new RoomError('Il n’y a rien à réclamer', 'NOTHING_TO_CLAIM');
    }
    if (claim.deadline !== null) throw new RoomError('La manche est déjà réclamée', 'ALREADY_CLAIMED');
    if (Date.now() < claim.since + CLAIM_IDLE_MS) {
      throw new RoomError('Laissez-lui encore un peu de temps', 'CLAIM_TOO_EARLY');
    }
    const idle = room.players.find((candidate) => candidate.seat === claim.idle);
    claim.deadline = Date.now() + CLAIM_GRACE_MS;
    claim.timer = later(() => this.onClaimExpired(room, claim), CLAIM_GRACE_MS);
    this.noticeAll(
      room,
      `${player.name} réclame la manche : ${idle?.name ?? 'l’adversaire'} a une minute pour proposer`,
      'info',
    );
    this.broadcast(room, []);
  }

  /** Enchaîner sur la manche suivante (R97). */
  ready(socketId: string): void {
    const { room, player } = this.requireSession(socketId);
    this.runAction(room, player.seat, { type: 'ready' });
  }

  /**
   * Abandon explicite : même effet qu'un délai de reconnexion dépassé, sans
   * attendre (R140). La manche en cours est annulée, le match est perdu, le
   * score ne bouge pas (R138, D10).
   */
  resign(socketId: string): void {
    const { room, player } = this.requireSession(socketId);
    if (!room.game || room.status !== 'playing') throw new RoomError('Aucune partie en cours');
    this.noticeAll(room, `${player.name} abandonne le match`, 'info');
    this.declareForfeit(room, [player.seat]);
  }

  // ── départs ────────────────────────────────────────────────────────────

  /**
   * Départ explicite.
   *
   * En partie, quitter la table, c'est abandonner (R140) : on ne met pas un
   * robot à la place, ce serait lui confier le code secret d'un joueur et
   * transformer un abandon en victoire volée.
   */
  leave(socketId: string): void {
    const session = this.sessions.get(socketId);
    if (!session) return;
    this.sessions.delete(socketId);
    const room = this.rooms.get(session.code);
    if (!room) return;
    const player = room.players.find((candidate) => candidate.id === session.playerId);
    if (!player) return;

    if (room.status === 'playing' && room.game) {
      this.noticeAll(room, `${player.name} a quitté la table`, 'info');
      this.declareForfeit(room, [player.seat]);
    }
    this.removePlayer(room, player);
  }

  /**
   * Coupure réseau : le siège est gardé et la table gèle (R135).
   *
   * Aucune phase ne change, aucun essai n'est perdu, et le code déjà soumis par
   * l'adversaire n'est pas révélé (R137). Passé le délai, forfait (R138).
   */
  disconnect(socketId: string): void {
    const session = this.sessions.get(socketId);
    if (!session) return;
    this.sessions.delete(socketId);
    const room = this.rooms.get(session.code);
    if (!room) return;
    const player = room.players.find((candidate) => candidate.id === session.playerId);
    if (!player) return;
    player.socketId = null;

    if (room.status === 'playing') {
      player.disconnectedUntil = Date.now() + DISCONNECT_GRACE_MS;
      player.graceTimer = later(() => this.onGraceExpired(room, player), DISCONNECT_GRACE_MS);
      this.noticeAll(room, `${player.name} s’est déconnecté, la partie est en pause`, 'info');
    } else if (room.status === 'lobby') {
      // Au salon, une déconnexion libère simplement la place : personne n'a
      // rien engagé, et la table doit rester ouverte au joueur suivant.
      this.removePlayer(room, player);
      return;
    } else {
      // Table finie : la place **reste**. Elle porte encore « Rejouer », et le
      // bilan — deux codes révélés, la phrase qui dit comment chacun est tombé
      // — est ce pour quoi on a joué le match. La libérer renvoyait à l'accueil
      // quiconque rechargeait après la dernière manche, avec « La partie a déjà
      // commencé » pour tout adieu : le jeton ne retrouvait plus personne.
      //
      // Aucun délai de grâce ici, et aucun forfait : il n'y a plus rien à
      // perdre. La table vide s'efface d'elle-même au `EMPTY_ROOM_TTL_MS`
      // ci-dessous, comme avant.
    }
    if (room.players.every((candidate) => candidate.socketId === null)) {
      room.emptySince = Date.now();
    }
    this.armTimers(room);
    this.broadcast(room, []);
  }

  // ── interne ────────────────────────────────────────────────────────────

  /**
   * Détache le socket de la table où il se trouvait éventuellement.
   * Sans cela, un même socket peut semer des tables où il reste inscrit comme
   * connecté : elles ne deviennent jamais vides et ne sont jamais recyclées.
   */
  private detach(socketId: string, keep?: Room): void {
    const session = this.sessions.get(socketId);
    if (!session) return;
    const room = this.rooms.get(session.code);
    if (room && room === keep) return;
    this.sessions.delete(socketId);
    if (!room) return;
    const player = room.players.find((candidate) => candidate.id === session.playerId);
    if (!player) return;
    if (room.status === 'playing' && room.game) this.declareForfeit(room, [player.seat]);
    this.removePlayer(room, player);
  }

  /**
   * Bridage des créations.
   *
   * L'horodatage n'est enregistré qu'une fois tous les contrôles passés : une
   * demande refusée ne doit pas consommer de quota, sinon un client qui insiste
   * s'enfonce tout seul et reste bloqué bien après avoir cessé.
   */
  private throttleCreation(origin: string): void {
    const now = Date.now();
    const recent = (this.creations.get(origin) ?? []).filter((at) => now - at < RATE_WINDOW_MS);
    if (recent.length >= MAX_ROOMS_PER_ORIGIN_PER_MINUTE) {
      throw new RoomError('Trop de tables créées, patientez une minute');
    }
    const held = [...this.rooms.values()].filter((room) => room.origin === origin).length;
    if (held >= MAX_ROOMS_PER_ORIGIN) {
      throw new RoomError('Trop de tables ouvertes depuis cette connexion');
    }
    recent.push(now);
    this.creations.set(origin, recent);
  }

  private throttleJoin(origin: string): void {
    const now = Date.now();
    const recent = (this.joins.get(origin) ?? []).filter((at) => now - at < RATE_WINDOW_MS);
    if (recent.length >= MAX_JOINS_PER_ORIGIN_PER_MINUTE) {
      throw new RoomError('Trop de tentatives, patientez un instant');
    }
    recent.push(now);
    this.joins.set(origin, recent);
  }

  private blankPlayer(
    name: string,
    seat: number,
    socketId: string | null,
    isBot: boolean,
  ): ServerPlayer {
    return {
      id: randomUUID(),
      token: randomUUID(),
      name,
      seat,
      socketId,
      isBot,
      disconnectedUntil: null,
      graceTimer: null,
      actionTimer: null,
      actionDeadline: null,
      actionDuration: null,
      actionKey: null,
      actionLeft: null,
      botTimer: null,
      botLevel: isBot ? DEFAULT_BOT_LEVEL : null,
      botKey: null,
      botDue: null,
      botLeft: null,
      botMemory: null,
    };
  }

  private freeSeat(room: Room): number {
    const taken = new Set(room.players.map((candidate) => candidate.seat));
    const free = ALL_SEATS.find((seat) => !taken.has(seat));
    if (free === undefined) throw new RoomError('Cette table est complète');
    return free;
  }

  private addPlayer(room: Room, socketId: string, name: string): ServerPlayer {
    const player = this.blankPlayer(
      this.availableName(room, null, name),
      this.freeSeat(room),
      socketId,
      false,
    );
    room.players.push(player);
    room.emptySince = null;
    this.sessions.set(socketId, { code: room.code, playerId: player.id });
    return player;
  }

  /** Remet à zéro ce qui n'a de sens que pendant un match. */
  private resetPlayerGameState(player: ServerPlayer): void {
    this.clearPlayerTimers(player);
    player.botMemory = null;
    player.botKey = null;
    player.botLeft = null;
    player.actionKey = null;
    player.actionLeft = null;
    player.disconnectedUntil = null;
  }

  /**
   * Applique une action au moteur, puis rediffuse.
   *
   * Le siège vient de la session, jamais du message : un client ne peut pas
   * prétendre être l'autre (R109). Le moteur refuse tout le reste (R122).
   */
  private runAction(room: Room, seat: number, action: Action): void {
    if (!room.game || room.status !== 'playing') throw new RoomError('Aucune partie en cours');
    try {
      const step = applyAction(room.game, action, rng, seat);
      room.game = step.state;
      this.afterGameChange(room, step.events);
    } catch (error) {
      // Une action illégale ne coûte rien : ni essai, ni manche (R121, D20).
      if (error instanceof IllegalActionError) throw new RoomError(error.message, error.code);
      throw error;
    }
  }

  /** Recalcule les minuteries et diffuse le nouvel état après chaque action. */
  private afterGameChange(room: Room, events: GameEvent[]): void {
    if (room.game?.phase === 'match-over') room.status = 'finished';
    this.armTimers(room, events);
    this.broadcast(room, events);
  }

  /**
   * La table est-elle gelée ?
   *
   * Dès qu'un joueur humain manque à l'appel, plus rien ne court : ni échéance
   * d'action, ni robot (R135). C'est le seul comportement qui ne punit pas une
   * coupure de réseau, et il est borné par le délai de reconnexion.
   */
  private frozen(room: Room): boolean {
    return room.players.some((player) => !player.isBot && player.socketId === null);
  }

  /**
   * Arme ce qui doit tourner à cet instant : rien hors partie, rien quand la
   * table est gelée, sinon l'échéance de chaque siège qui doit jouer, la
   * réflexion du robot et la réclamation éventuelle.
   *
   * `events` est le lot qui vient d'être produit : le robot attend que l'écran
   * l'ait raconté avant de commencer à réfléchir (`narrationMs`).
   */
  private armTimers(room: Room, events: readonly GameEvent[] = []): void {
    const game = room.game;
    this.clearTimers(room);
    if (!game || room.status !== 'playing' || this.frozen(room)) {
      this.pauseBots(room);
      this.cancelClaim(room);
      return;
    }

    for (const player of room.players) {
      const view = viewFor(game, player.seat);
      const waiting = waitingFor(view);

      if (player.isBot) {
        this.armBot(room, player, view, waiting, events);
        continue;
      }
      if (waiting === null) continue;
      const key = waitingKey(view, waiting);
      if (key !== player.actionKey) {
        player.actionKey = key;
        player.actionLeft = null;
      }
      if (waiting === 'guess') continue; // aucune échéance sur un coup (H6)
      const timeout = TIMEOUT_OF[waiting];
      if (timeout === undefined) continue; // compose/ready sont toujours définis ci-dessus
      const delay = player.actionLeft ?? timeout;
      player.actionDeadline = Date.now() + delay;
      player.actionDuration = timeout;
      player.actionTimer = later(() => this.onActionTimeout(room, player, waiting), delay);
    }
    this.armClaim(room, game);
  }

  /**
   * Le rendez-vous du robot.
   *
   * Une attente neuve (son propre coup, une manche qui s'ouvre) lui donne une
   * réflexion neuve, comptée après le récit du lot qui l'a fait naître. Une
   * attente inchangée garde sa minuterie : les coups de l'adversaire ne le
   * réarment plus. Après un gel, il reprend avec le temps qui lui restait.
   */
  private armBot(
    room: Room,
    player: ServerPlayer,
    view: GameView,
    waiting: Waiting | null,
    events: readonly GameEvent[],
  ): void {
    if (waiting === null) {
      if (player.botTimer) clearTimeout(player.botTimer);
      player.botTimer = null;
      player.botKey = null;
      player.botDue = null;
      player.botLeft = null;
      return;
    }
    const key = waitingKey(view, waiting);
    if (key === player.botKey && player.botTimer !== null) return;

    let delay: number;
    if (key === player.botKey && player.botLeft !== null) {
      delay = player.botLeft;
    } else {
      const forced = forcedBotDelayMs();
      if (forced !== null) {
        delay = forced;
      } else {
        const thought = botThinkMs(
          view,
          rng,
          player.botLevel ?? DEFAULT_BOT_LEVEL,
          player.botMemory ?? undefined,
        );
        if (thought.memory) player.botMemory = thought.memory;
        delay = narrationMs(events, view.options.colonnes) + thought.ms;
      }
    }
    player.botKey = key;
    player.botLeft = null;
    player.botDue = Date.now() + delay;
    player.botTimer = later(() => this.playBot(room, player), delay);
  }

  /** Table gelée : chaque robot garde le temps de réflexion qu'il lui restait. */
  private pauseBots(room: Room): void {
    for (const player of room.players) {
      if (!player.isBot || player.botTimer === null) continue;
      clearTimeout(player.botTimer);
      player.botTimer = null;
      player.botLeft = player.botDue === null ? null : Math.max(0, player.botDue - Date.now());
      player.botDue = null;
    }
  }

  /**
   * Repère la manche qui ne dépend plus que d'un joueur (R73 bis, R81 bis).
   *
   * Seul un humain réclame : le robot est patient, et un humain qui réfléchit
   * longtemps contre la machine n'a pas à voir surgir un compte à rebours.
   */
  private armClaim(room: Room, game: GameState): void {
    const claimant = room.players.find(
      (player) => !player.isBot && claimableBy(game, player.seat),
    );
    if (!claimant) {
      this.cancelClaim(room);
      return;
    }
    const key = [game.round, game.leg, ...ALL_SEATS.map((seat) => game.attempts[seat]?.length ?? 0)].join(':');
    if (room.claim?.key === key && room.claim.claimant === claimant.seat) return;
    this.cancelClaim(room);
    room.claim = {
      key,
      claimant: claimant.seat,
      idle: opponentOf(claimant.seat),
      since: Date.now(),
      deadline: null,
      timer: null,
    };
  }

  private cancelClaim(room: Room): void {
    if (room.claim?.timer) clearTimeout(room.claim.timer);
    room.claim = null;
  }

  /** L'adversaire n'a pas proposé dans le délai : la manche revient à qui l'a réclamée. */
  private onClaimExpired(room: Room, claim: Claim): void {
    claim.timer = null;
    const game = room.game;
    if (room.claim !== claim || !game || room.status !== 'playing' || this.frozen(room)) return;
    room.claim = null;
    const claimant = room.players.find((player) => player.seat === claim.claimant);
    const idle = room.players.find((player) => player.seat === claim.idle);
    try {
      const step = claimRound(game, claim.claimant);
      this.noticeAll(
        room,
        `${idle?.name ?? 'L’adversaire'} n’a pas proposé à temps : la manche revient à ${claimant?.name ?? 'son adversaire'}`,
        'info',
      );
      room.game = step.state;
      this.afterGameChange(room, step.events);
    } catch (error) {
      console.error('Réclamation impossible :', error);
      this.armTimers(room);
    }
  }

  /**
   * Éteint les minuteries d'action en **mémorisant le temps restant** : quand
   * la table repart, chacun retrouve son horloge là où elle s'était arrêtée.
   * Les robots et la réclamation ont leurs propres règles, ci-dessus.
   */
  private clearTimers(room: Room): void {
    for (const player of room.players) {
      if (player.actionTimer) clearTimeout(player.actionTimer);
      if (player.actionDeadline !== null) {
        player.actionLeft = Math.max(0, player.actionDeadline - Date.now());
      }
      player.actionTimer = null;
      player.actionDeadline = null;
      player.actionDuration = null;
    }
  }

  private clearPlayerTimers(player: ServerPlayer): void {
    if (player.actionTimer) clearTimeout(player.actionTimer);
    if (player.botTimer) clearTimeout(player.botTimer);
    if (player.graceTimer) clearTimeout(player.graceTimer);
    player.actionTimer = null;
    player.botTimer = null;
    player.botDue = null;
    player.graceTimer = null;
    player.actionDeadline = null;
    player.actionDuration = null;
    player.disconnectedUntil = null;
  }

  private endGrace(player: ServerPlayer): void {
    if (player.graceTimer) clearTimeout(player.graceTimer);
    player.graceTimer = null;
    player.disconnectedUntil = null;
  }

  /**
   * Le joueur n'a pas joué à temps.
   *
   * Le serveur agit à sa place plutôt que de laisser la table figée : un code
   * au hasard s'il devait composer, et le `ready` manquant s'il bloquait
   * l'enchaînement. Il ne joue jamais *bien* à sa place : s'absenter ne doit
   * rien rapporter. `'guess'` n'arrive plus jamais ici (H6) : `armTimers` ne
   * l'arme pas, et le type de `waiting` l'interdit désormais.
   */
  private onActionTimeout(room: Room, player: ServerPlayer, waiting: 'compose' | 'ready'): void {
    player.actionTimer = null;
    player.actionDeadline = null;
    player.actionDuration = null;
    player.actionLeft = null;
    const game = room.game;
    if (!game || room.status !== 'playing' || this.frozen(room)) return;
    // L'état a pu changer entre l'armement et le déclenchement : on ne force
    // que ce que la vue réclame encore.
    if (waitingFor(viewFor(game, player.seat)) !== waiting) {
      this.armTimers(room);
      return;
    }
    try {
      switch (waiting) {
        case 'compose': {
          // Le serveur compose à la place d'un joueur **présent** — un absent
          // gèle la table (R137), et le battement de cœur repère désormais la
          // connexion morte qui se faisait passer pour présente. Il le dit :
          // à l'intéressé par un avis qu'il peut reconnaître (`AUTO_CODE`), à
          // l'autre en clair, et dans `RoomView.autoCoded` pour qui recharge
          // (R54 bis).
          const key = `${String(game.round)}:${String(game.leg)}`;
          const seats = room.autoCoded?.key === key ? room.autoCoded.seats : [];
          room.autoCoded = { key, seats: [...seats, player.seat] };
          for (const each of room.players) {
            if (!each.socketId) continue;
            if (each === player) {
              this.emitter.notice(
                each.socketId,
                'Le temps de composer est écoulé : le serveur a tiré votre code au hasard',
                'info',
                'AUTO_CODE',
              );
            } else {
              this.emitter.notice(
                each.socketId,
                `${player.name} n’a pas composé à temps : le serveur a tiré son code au hasard`,
                'info',
              );
            }
          }
          this.runAction(room, player.seat, {
            type: 'submit-code',
            code: randomCode(game.options, rng),
          });
          return;
        }
        case 'ready':
          this.runAction(room, player.seat, { type: 'ready' });
          return;
      }
    } catch (error) {
      // Un dépassement mal placé ne doit jamais faire tomber le serveur.
      console.error('Dépassement de temps ignoré :', error);
      this.armTimers(room);
    }
  }

  /** Délai de reconnexion dépassé : forfait (R138, R141). */
  private onGraceExpired(room: Room, player: ServerPlayer): void {
    player.graceTimer = null;
    if (player.socketId !== null || room.status !== 'playing') return;
    const absent = room.players
      .filter((candidate) => !candidate.isBot && candidate.socketId === null)
      .map((candidate) => candidate.seat);
    if (absent.length === 0) return;
    this.noticeAll(room, `${player.name} n’est pas revenu : match perdu par forfait`, 'info');
    this.declareForfeit(room, absent);
  }

  /**
   * Clôt le match par forfait.
   *
   * Le moteur produit `round-over` (manche annulée, codes révélés) puis
   * `match-over` avec le siège présent pour vainqueur et le score inchangé
   * (R138, R142). Le serveur ne fabrique aucun de ces événements lui-même.
   */
  private declareForfeit(room: Room, absent: readonly number[]): void {
    const game = room.game;
    if (!game || room.status !== 'playing') return;
    try {
      const step = forfeit(game, absent);
      room.game = step.state;
      this.afterGameChange(room, step.events);
    } catch (error) {
      console.error('Forfait impossible :', error);
    }
  }

  /**
   * Fait jouer le robot. Il ne voit que sa propre `GameView` : il ne peut ni
   * tricher — le code cherché n'y figure pas (R98) — ni réimplémenter une
   * règle. Sa mémoire est rangée sur son siège entre deux coups.
   */
  private playBot(room: Room, player: ServerPlayer): void {
    player.botTimer = null;
    const game = room.game;
    if (!game || room.status !== 'playing' || !player.isBot) return;
    try {
      const step = chooseAction(
        viewFor(game, player.seat),
        rng,
        player.botMemory ?? undefined,
        player.botLevel ?? DEFAULT_BOT_LEVEL,
      );
      player.botMemory = step.memory;
      if (step.action === null) return;
      this.runAction(room, player.seat, step.action);
    } catch (error) {
      // Un robot qui bafouille ne doit jamais figer la table : l'échéance de
      // l'action prendra le relais.
      console.error('Robot bloqué :', error);
      this.armTimers(room);
    }
  }

  /** Retire définitivement un joueur de la table. */
  private removePlayer(room: Room, player: ServerPlayer): void {
    this.clearPlayerTimers(player);
    room.players = room.players.filter((candidate) => candidate !== player);
    // Une table où il ne reste que le robot n'a plus de raison d'exister.
    if (room.players.every((candidate) => candidate.isBot)) {
      this.destroy(room);
      return;
    }
    if (room.hostId === player.id) room.hostId = this.nextHost(room);
    if (room.players.every((candidate) => candidate.socketId === null)) {
      room.emptySince = Date.now();
    }
    this.armTimers(room);
    this.broadcast(room, []);
  }

  /** Successeur de l'hôte qui s'en va : un humain de préférence. */
  private nextHost(room: Room): string {
    const human = room.players.find((candidate) => !candidate.isBot);
    return (human ?? room.players[0])?.id ?? '';
  }

  /**
   * Diffusion.
   *
   * **Le seul endroit du serveur qui parle de la partie à un client.** Chaque
   * siège reçoit `viewFor(state, seat)` et rien d'autre : jamais l'état brut,
   * jamais la vue du voisin (R100, D15). Les événements passent par le même
   * filtre (R127).
   */
  private broadcast(room: Room, events: GameEvent[]): void {
    const view = this.roomView(room);
    // Un seul horodatage pour tout le lot : les clients partagent la même
    // référence de temps, et donc le même compte à rebours.
    const serverNow = Date.now();
    for (const player of room.players) {
      if (!player.socketId) continue;
      const game = room.game ? viewFor(room.game, player.seat) : null;
      this.emitter.toSocket(player.socketId, {
        room: view,
        game,
        events: eventsFor(player.seat, events),
        serverNow,
      });
    }

    // Toute mutation d'une table passe par ici avant d'atteindre un joueur :
    // c'est donc le seul crochet dont la persistance a besoin. Un état rangé
    // sans avoir été diffusé n'existe pour personne.
    this.persist();
  }

  private noticeAll(room: Room, message: string, tone: 'info' | 'error'): void {
    for (const player of room.players) {
      if (player.socketId) this.emitter.notice(player.socketId, message, tone);
    }
  }

  private roomView(room: Room): RoomView {
    const claim = room.claim;
    const autoKey = room.game ? `${String(room.game.round)}:${String(room.game.leg)}` : null;
    const players: PlayerInfo[] = room.players.map((player) => ({
      id: player.id,
      name: player.name,
      seat: player.seat,
      connected: player.isBot || player.socketId !== null,
      isHost: player.id === room.hostId,
      isBot: player.isBot,
      botLevel: player.isBot ? (player.botLevel ?? DEFAULT_BOT_LEVEL) : null,
      // Personne ne joue jamais à la place d'un joueur déconnecté : la table
      // gèle et attend (R135). Le champ existe dans le contrat partagé, il
      // reste faux ici — et c'est une propriété, pas un oubli.
      standIn: false,
      disconnectedUntil: player.disconnectedUntil,
    }));
    return {
      code: room.code,
      status: room.status,
      options: room.options,
      hostId: room.hostId,
      minPlayers: MIN_PLAYERS,
      maxPlayers: MAX_PLAYERS,
      players,
      reconnectGraceMs: DISCONNECT_GRACE_MS,
      // Les minuteries que le serveur tient déjà pour reprendre la main sur un
      // joueur absent. Sans les diffuser, le tour passerait sans prévenir.
      // L'échéance d'une manche réclamée s'affiche comme les autres, chez
      // celui qui doit proposer : « Tom attend votre proposition ».
      deadlines: room.players.map(
        (player) =>
          player.actionDeadline ??
          (claim?.deadline != null && claim.idle === player.seat ? claim.deadline : null),
      ),
      deadlineDurationMs:
        room.players.find((player) => player.actionDuration !== null)?.actionDuration ??
        (claim?.deadline != null ? CLAIM_GRACE_MS : null),
      claimableAt: ALL_SEATS.map((seat) =>
        claim && claim.claimant === seat && claim.deadline === null
          ? claim.since + CLAIM_IDLE_MS
          : null,
      ),
      claimedBy: claim?.deadline != null ? claim.claimant : null,
      autoCoded: ALL_SEATS.map(
        (seat) => autoKey !== null && room.autoCoded?.key === autoKey && room.autoCoded.seats.includes(seat),
      ),
    };
  }

  private requireRoom(code: unknown): Room {
    const room = this.rooms.get(sanitizeCode(code));
    if (!room) throw new RoomError('Aucune table avec ce code');
    return room;
  }

  private requireSession(socketId: string): { room: Room; player: ServerPlayer } {
    const session = this.sessions.get(socketId);
    if (!session) throw new RoomError('Vous n’êtes à aucune table');
    const room = this.rooms.get(session.code);
    if (!room) throw new RoomError('Cette table n’existe plus');
    const player = room.players.find((candidate) => candidate.id === session.playerId);
    if (!player) throw new RoomError('Vous n’êtes plus à cette table');
    return { room, player };
  }

  /** Renvoie `wanted` s'il ne double personne, sinon un nom suffixé. */
  private availableName(room: Room, player: ServerPlayer | null, wanted: string): string {
    const taken = (name: string): boolean =>
      room.players.some((candidate) => candidate !== player && candidate.name === name);
    if (!taken(wanted)) return wanted;
    // Deux joueurs du même nom à la même table, c'est une confusion offerte.
    for (let suffix = 2; suffix <= MAX_PLAYERS + 1; suffix += 1) {
      const candidate = `${wanted.slice(0, MAX_NAME_LENGTH - 2)} ${String(suffix)}`;
      if (!taken(candidate)) return candidate;
    }
    return player?.name ?? wanted;
  }

  private freshCode(): string {
    for (let attempt = 0; attempt < 100; attempt += 1) {
      let code = '';
      for (let index = 0; index < CODE_LENGTH; index += 1) {
        code += CODE_ALPHABET[randomInt(0, CODE_ALPHABET.length)];
      }
      if (!this.rooms.has(code)) return code;
    }
    throw new RoomError('Impossible de créer une table pour le moment');
  }

  private destroy(room: Room): void {
    for (const player of room.players) this.clearPlayerTimers(player);
    this.rooms.delete(room.code);
    // Une table recyclée ne diffuse plus rien : sans ce rappel, elle
    // ressusciterait au prochain démarrage.
    this.persist();
  }

  private sweep(): void {
    const now = Date.now();
    for (const attempts of [this.creations, this.joins]) {
      for (const [origin, stamps] of attempts) {
        const recent = stamps.filter((at) => now - at < RATE_WINDOW_MS);
        if (recent.length === 0) attempts.delete(origin);
        else attempts.set(origin, recent);
      }
    }
    for (const room of [...this.rooms.values()]) {
      // On recalcule ici plutôt que de se fier au seul chemin de déconnexion :
      // une table peut se vider par des chemins moins évidents.
      if (room.players.some((player) => player.socketId !== null)) {
        room.emptySince = null;
      } else {
        room.emptySince ??= now;
        if (now - room.emptySince > EMPTY_ROOM_TTL_MS) this.destroy(room);
      }
    }
  }
}
