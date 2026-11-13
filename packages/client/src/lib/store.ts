/**
 * État client.
 *
 * Deux vérités cohabitent ici, et il faut les distinguer pour comprendre le
 * reste : `game` est l'état du serveur, immédiatement à jour, seul autorisé à
 * décider ce qui est jouable ; `shown` est ce qu'on *voit*, qui traîne derrière
 * le temps des animations. C'est la file (`queue.ts`) qui rapproche l'un de
 * l'autre, battement par battement, et qui les recale à la fin de chaque lot.
 *
 * Aucun composant ne doit lire `game.myAttempts` en entier pour dessiner la
 * grille : il verrait le verdict avant que la proposition ne se pose. On passe
 * par `visibleAttempts`.
 */

import { create } from 'zustand';

import {
  CLAIM_GRACE_MS,
  type Attempt,
  type GameEvent,
  type GameView,
  type NoticePayload,
  type RoomView,
  type SyncPayload,
} from '@mastommind/engine';

import { nextClockOffset } from './clock.js';
import type { Beat } from './queue.js';

export interface Notice {
  id: number;
  message: string;
  tone: 'info' | 'error';
}

/** Bannière courte déclenchée par un évènement du moteur. */
export interface Announcement {
  id: number;
  text: string;
  detail: string | null;
  /** Siège concerné, pour teinter la bannière. `null` si la table entière est visée. */
  seat: number | null;
  tone: 'good' | 'bad' | 'neutral';
}

/** Évènement en cours de mise en scène, tel que la file le sert. */
export interface BeatView {
  /** Change à chaque battement, même à évènement identique : c'est la clé d'animation. */
  id: number;
  event: GameEvent;
}

interface StoreState {
  connected: boolean;
  playerId: string | null;
  room: RoomView | null;
  game: GameView | null;
  /** Propositions visibles par siège : `shown[seat]` lignes de l'historique. */
  shown: number[];
  beat: BeatView | null;
  /** Vrai tant que l'affichage n'a pas rattrapé le serveur : on neutralise les actions. */
  syncing: boolean;
  /** `serverNow - Date.now()` au moment de l'ancrage. `null` avant le premier `sync`. */
  clockOffset: number | null;
  notices: Notice[];
  announcements: Announcement[];
  /**
   * La dernière manche **réclamée** (R73 bis, R81 bis), d'après
   * `round-over.claimedBy` : la vue de partie ne le garde pas, l'écran de fin
   * en a besoin pour dire pourquoi la manche est tombée.
   */
  claimed: { round: number; seat: number } | null;

  setConnected: (connected: boolean) => void;
  setPlayerId: (playerId: string | null) => void;
  setSyncing: (syncing: boolean) => void;
  pushNotice: (message: string, tone?: 'info' | 'error') => void;
  /** Un avis du serveur : reconnaît ceux qui ont un code machine (`AUTO_CODE`). */
  receiveNotice: (notice: NoticePayload) => void;
  dismissNotice: (id: number) => void;
  dismissAnnouncement: (id: number) => void;
  applyState: (payload: SyncPayload) => void;
  playBeat: (beat: Beat) => void;
  reset: () => void;
}

/** Au-delà, les messages se recouvrent au lieu d'informer. */
const MAX_NOTICES = 3;
const MAX_ANNOUNCEMENTS = 2;

/** Deux sièges, exactement (R1) : l'affichage n'a jamais d'autre forme. */
const NOTHING_SHOWN: number[] = [0, 0];

let sequence = 0;
const nextId = (): number => (sequence += 1);

/**
 * Ce que l'écran a le droit d'afficher, après la vérité du serveur.
 *
 * On ne laisse jamais l'affichage *dépasser* la vérité — une manche neuve
 * ramène les compteurs à zéro et il faut suivre — mais on ne le fait jamais
 * avancer non plus : c'est le battement de clôture qui s'en charge, une fois
 * les évènements joués.
 */
function clampShown(shown: readonly number[], game: GameView | null): number[] {
  if (game === null) return [...NOTHING_SHOWN];
  return game.attemptsUsed.map((used, seat) => Math.min(shown[seat] ?? 0, used));
}

export const useStore = create<StoreState>((set) => ({
  connected: false,
  playerId: null,
  room: null,
  game: null,
  shown: [...NOTHING_SHOWN],
  beat: null,
  syncing: false,
  clockOffset: null,
  notices: [],
  announcements: [],
  claimed: null,

  setConnected: (connected) => set({ connected }),
  setPlayerId: (playerId) => set({ playerId }),
  setSyncing: (syncing) => set({ syncing }),

  // Un joueur qui s'acharne sur une action interdite ne doit pas noyer l'écran :
  // on ignore la répétition immédiate et on ne garde que les derniers messages.
  pushNotice: (message, tone = 'info') =>
    set((state) => {
      const last = state.notices[state.notices.length - 1];
      if (last !== undefined && last.message === message) return state;
      return {
        notices: [...state.notices, { id: nextId(), message, tone }].slice(-MAX_NOTICES),
      };
    }),

  receiveNotice: ({ message, tone, code }) =>
    useStore.getState().pushNotice(code === 'AUTO_CODE' ? AUTO_CODE_MESSAGE : message, tone),

  dismissNotice: (id) =>
    set((state) => ({ notices: state.notices.filter((notice) => notice.id !== id) })),

  dismissAnnouncement: (id) =>
    set((state) => ({
      announcements: state.announcements.filter((announcement) => announcement.id !== id),
    })),

  applyState: (payload) =>
    set((state) => {
      // Le coup de sifflet : une réclamation commence. Un `sync` qui la répète
      // ne resiffle pas, et qui recharge la page la lit sur le billet, sans
      // coup de sifflet (pas de table connue avant).
      const avant = state.room?.claimedBy ?? null;
      const apres = payload.room.claimedBy ?? null;
      const sifflet =
        state.room !== null && apres !== null && apres !== avant ? claimAnnouncement(payload.room, apres) : null;
      if (sifflet !== null && typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('mastommind:sifflet', { detail: { seat: apres } }));
      }
      return {
        room: payload.room,
        game: payload.game,
        clockOffset: nextClockOffset(state.clockOffset, payload.serverNow, Date.now()),
        shown: clampShown(state.shown, payload.game),
        ...(sifflet === null
          ? {}
          : { announcements: [...state.announcements, sifflet].slice(-MAX_ANNOUNCEMENTS) }),
      };
    }),

  playBeat: (beat) =>
    set((state) => {
      // Battement de clôture : l'affichage se recale sur la vérité du serveur.
      // C'est ce qui rend la file auto-réparatrice, sans jamais dériver.
      if (beat.event === null) {
        return {
          shown: state.game === null ? [...NOTHING_SHOWN] : [...state.game.attemptsUsed],
          beat: null,
        };
      }

      const shown = [...state.shown];
      for (const reveal of beat.reveal) shown[reveal.seat] = reveal.count;

      const announcement = describe(beat.event, state.room);
      const event = beat.event;
      const claimed =
        event.type === 'round-over'
          ? event.claimedBy === undefined
            ? null
            : { round: event.round, seat: event.claimedBy }
          : event.type === 'round-started'
            ? null
            : state.claimed;
      return {
        shown,
        claimed,
        beat: { id: nextId(), event: beat.event },
        announcements:
          announcement === null
            ? state.announcements
            : [...state.announcements, announcement].slice(-MAX_ANNOUNCEMENTS),
      };
    }),

  reset: () =>
    set({
      room: null,
      game: null,
      playerId: null,
      shown: [...NOTHING_SHOWN],
      beat: null,
      syncing: false,
      announcements: [],
      claimed: null,
    }),
}));

/** L'avis `AUTO_CODE`, dit dans la langue de la table. */
export const AUTO_CODE_MESSAGE =
  'Le temps de composer est écoulé : le contrôleur a tiré votre code au hasard.';

function claimAnnouncement(room: RoomView, seat: number): Announcement {
  const other = room.players.find((player) => player.seat !== seat);
  return {
    id: nextId(),
    text: 'Le contrôleur siffle',
    detail: `${nameAtSeat(room, seat)} réclame la manche : ${other?.name ?? 'son adversaire'} a ${String(Math.round(CLAIM_GRACE_MS / 1000))} s pour proposer`,
    seat,
    tone: 'bad',
  };
}

/* ------------------------------------------------------------------ */
/* Sélecteurs                                                          */
/* ------------------------------------------------------------------ */

/** Le joueur local, tel que la table le décrit. */
export function selectMe(state: { room: RoomView | null; playerId: string | null }) {
  if (state.room === null || state.playerId === null) return undefined;
  const id = state.playerId;
  return state.room.players.find((player) => player.id === id);
}

export function playerAtSeat(room: RoomView | null, seat: number) {
  return room?.players.find((candidate) => candidate.seat === seat);
}

export function nameAtSeat(room: RoomView | null, seat: number): string {
  return playerAtSeat(room, seat)?.name ?? `Siège ${String(seat + 1)}`;
}

/**
 * Échéance d'un siège, dans l'horloge du serveur.
 *
 * Le contrat annonce « l'échéance de chaque siège », mais `rooms.ts` remplit
 * `deadlines` avec `room.players.map(...)`, c'est-à-dire dans l'ordre du
 * *tableau* des joueurs — et `room:seat` échange les numéros de siège sans
 * réordonner ce tableau. Les deux ordres coïncident jusqu'au premier échange de
 * place, et divergent ensuite.
 *
 * On lit donc comme le serveur écrit, en repassant par `players`. Tout le
 * client passe par cette fonction : le jour où le serveur indexera par siège,
 * il n'y aura qu'une ligne à corriger. Voir la note de rendu.
 */
export function deadlineForSeat(room: RoomView | null, seat: number): number | null {
  if (room === null) return null;
  const index = room.players.findIndex((player) => player.seat === seat);
  if (index < 0) return null;
  return room.deadlines[index] ?? null;
}

/**
 * Les propositions qu'on a le droit de dessiner.
 *
 * `count` vient de `shown`, jamais de `attemptsUsed` : c'est toute la
 * différence entre une ligne qui arrive et une ligne déjà là.
 */
/**
 * Le code de ce siège, pour la manche (ou le temps) en cours, a été tiré au
 * hasard par le serveur faute d'avoir été composé à temps (R54 bis).
 * **Indexé par siège**, contrairement à `deadlines`.
 */
export function codeTireAuHasard(room: RoomView | null, seat: number): boolean {
  return room?.autoCoded?.[seat] ?? false;
}

export function visibleAttempts(attempts: readonly Attempt[], count: number): Attempt[] {
  return attempts.slice(0, Math.max(0, count));
}

/* ------------------------------------------------------------------ */
/* Traduction des évènements en bannières                              */
/* ------------------------------------------------------------------ */

/**
 * Traduit un évènement en bannière lisible, ou `null` s'il n'en mérite pas.
 *
 * Tout n'est pas à annoncer : une proposition et son verdict se lisent sur la
 * grille, et une bannière par ligne ferait du bruit. On ne dit que ce que la
 * grille ne montre pas d'elle-même — ce qui vient de changer de phase, et ce
 * qui vient d'être gagné.
 */
function describe(event: GameEvent, room: RoomView | null): Announcement | null {
  switch (event.type) {
    case 'code-submitted':
      return {
        id: nextId(),
        text: `${nameAtSeat(room, event.seat)} a scellé son code`,
        detail: 'Il ne pourra plus le changer',
        seat: event.seat,
        tone: 'neutral',
      };

    case 'round-started':
      return {
        id: nextId(),
        text: `Manche ${String(event.round)}`,
        detail:
          event.codersSeat.length > 1
            ? 'Chacun compose son code'
            : `${nameAtSeat(room, event.codersSeat[0] ?? 0)} compose`,
        seat: event.codersSeat.length === 1 ? (event.codersSeat[0] ?? null) : null,
        tone: 'neutral',
      };

    case 'code-cracked':
      return {
        id: nextId(),
        text: `${nameAtSeat(room, event.seat)} casse le code !`,
        detail: `en ${String(event.attempts)} essai${event.attempts > 1 ? 's' : ''}`,
        seat: event.seat,
        tone: 'good',
      };

    case 'attempts-exhausted':
      return {
        id: nextId(),
        text: `${nameAtSeat(room, event.seat)} est à court d’essais`,
        detail: 'le code lui restera inconnu',
        seat: event.seat,
        tone: 'bad',
      };

    case 'round-over':
      // Une manche nulle ne consomme rien et se rejoue (R94, D9) : le dire
      // évite de croire que le score s'est perdu.
      return {
        id: nextId(),
        text:
          event.winner === null
            ? `Manche ${String(event.round)} nulle`
            : `${nameAtSeat(room, event.winner)} remporte la manche ${String(event.round)}`,
        detail:
          event.winner === null
            ? 'on la rejoue, le score ne bouge pas'
            : event.claimedBy !== undefined
              ? 'manche réclamée : l’adversaire ne proposait plus'
              : null,
        seat: event.winner,
        tone: event.winner === null ? 'neutral' : 'good',
      };

    case 'match-over':
      return {
        id: nextId(),
        text:
          event.winner === null
            ? 'Match nul'
            : `${nameAtSeat(room, event.winner)} remporte le match`,
        detail: event.scores.join(' — '),
        seat: event.winner,
        tone: event.winner === null ? 'neutral' : 'good',
      };

    case 'guess-made':
      return null;
  }
}
