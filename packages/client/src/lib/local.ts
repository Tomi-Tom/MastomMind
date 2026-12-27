/**
 * Une partie à deux sur un seul appareil : le moteur, sans serveur.
 *
 * Tout ce qui se décide ici est pur ; seuls `sauver`, `charger` et `oublier`
 * touchent au stockage. Les règles restent celles du moteur : on ne fait
 * qu'attribuer chaque action à qui tient le téléphone.
 *
 * Le secret : l'écran est lu par les deux joueurs. `vueLocale` retire donc
 * **aussi** le code du joueur actif, que `viewFor` lui montrerait — tant qu'il
 * n'est pas révélé, aucun code ne sort d'ici.
 */

import {
  applyAction,
  codersFor,
  createGame,
  decodersFor,
  isDone,
  opponentOf,
  viewFor,
  type GameEvent,
  type GameState,
  type GameView,
  type Rng,
  type RoomOptions,
  type RoomView,
  type SyncPayload,
} from '@mastommind/engine';

export interface PartieLocale {
  v: 1;
  noms: [string, string];
  state: GameState;
  /** À qui de chercher, quand les deux cherchent à tour de rôle. */
  tour: number;
}

export function nouvellePartie(noms: [string, string], options: RoomOptions, rng: Rng): PartieLocale {
  const state = createGame({ options }, rng);
  return { v: 1, noms, state, tour: state.firstCoder };
}

/**
 * Le joueur attendu, ou `null` quand la manche est finie.
 *
 * Le moteur change de premier joueur à chaque manche : c'est lui qui compose,
 * puis cherche en premier. L'avantage du trait tourne donc tout seul.
 */
export function joueurAttendu({ state, tour }: PartieLocale): number | null {
  if (state.phase === 'composing') {
    const manque = codersFor(state).filter((seat) => state.codes[seat] === null);
    return manque.includes(state.firstCoder) ? state.firstCoder : (manque[0] ?? null);
  }
  if (state.phase === 'guessing') {
    const cherchent = decodersFor(state).filter((seat) => !isDone(state, seat));
    return cherchent.includes(tour) ? tour : (cherchent[0] ?? null);
  }
  return null;
}

export type CoupLocal = { type: 'submit-code'; code: number[] } | { type: 'guess'; guess: number[] } | { type: 'ready' };

export function jouerLocal(partie: PartieLocale, coup: CoupLocal, rng: Rng): { partie: PartieLocale; events: GameEvent[] } {
  if (coup.type === 'ready') {
    // Un seul écran, un seul bouton : les deux joueurs enchaînent ensemble.
    const un = applyAction(partie.state, coup, rng, 0);
    const deux = applyAction(un.state, coup, rng, 1);
    return {
      partie: { ...partie, state: deux.state, tour: deux.state.firstCoder },
      events: [...un.events, ...deux.events],
    };
  }
  const seat = joueurAttendu(partie);
  const { state, events } = applyAction(partie.state, coup, rng, seat ?? undefined);
  const tour = coup.type === 'guess' && seat !== null ? opponentOf(seat) : partie.tour;
  return { partie: { ...partie, state, tour }, events };
}

/** La table vue par les deux à la fois : aucun code n'y figure avant d'être révélé. */
export function vueLocale(partie: PartieLocale): GameView {
  const { state } = partie;
  const seat = joueurAttendu(partie) ?? state.winner ?? state.roundWinner ?? 0;
  const vue = viewFor(state, seat);
  return { ...vue, codes: vue.codes.map((code, owner) => (state.revealed[owner] === true ? code : null)) };
}

export const idLocal = (seat: number): string => `local-${String(seat)}`;

export function salleLocale({ noms, state }: PartieLocale): RoomView {
  return {
    code: '',
    status: state.phase === 'match-over' ? 'finished' : 'playing',
    options: state.options,
    hostId: idLocal(0),
    minPlayers: 2,
    maxPlayers: 2,
    players: noms.map((name, seat) => ({
      id: idLocal(seat),
      name,
      seat,
      connected: true,
      isHost: seat === 0,
      isBot: false,
      standIn: false,
      disconnectedUntil: null,
    })),
    reconnectGraceMs: 0,
    deadlines: [null, null],
    deadlineDurationMs: null,
  };
}

export function envoiLocal(partie: PartieLocale, events: GameEvent[], serverNow: number): SyncPayload {
  return { room: salleLocale(partie), game: vueLocale(partie), events, serverNow };
}

/* ------------------------------------------------------------------ */
/* Ce qui survit à un rechargement                                     */
/* ------------------------------------------------------------------ */

const CLE_PARTIE = 'mastommind.local';
const CLE_REGLAGES = 'mastommind.local.reglages';

export interface ReglagesLocaux {
  noms: [string, string];
  options: unknown;
}

function lire(cle: string): unknown {
  try {
    const brut = localStorage.getItem(cle);
    return brut === null ? null : (JSON.parse(brut) as unknown);
  } catch {
    return null;
  }
}

function ecrire(cle: string, valeur: unknown): void {
  try {
    localStorage.setItem(cle, JSON.stringify(valeur));
  } catch {
    // Stockage plein ou interdit : la partie continue, elle ne survivra pas.
  }
}

const deuxNoms = (x: unknown): x is [string, string] =>
  Array.isArray(x) && x.length === 2 && x.every((nom) => typeof nom === 'string');

export function sauverPartie(partie: PartieLocale): void {
  ecrire(CLE_PARTIE, partie);
}

/** La partie en cours, ou `null` s'il n'y en a pas — ou qu'elle est illisible. */
export function chargerPartie(): PartieLocale | null {
  const lu = lire(CLE_PARTIE);
  if (typeof lu !== 'object' || lu === null || !('v' in lu) || lu.v !== 1) return null;
  if (!('noms' in lu) || !deuxNoms(lu.noms)) return null;
  try {
    const partie = lu as PartieLocale;
    vueLocale(partie);
    return partie;
  } catch {
    return null;
  }
}

export function oublierPartie(): void {
  try {
    localStorage.removeItem(CLE_PARTIE);
  } catch {
    // Rien à oublier.
  }
}

export function sauverReglages(reglages: ReglagesLocaux): void {
  ecrire(CLE_REGLAGES, reglages);
}

export function chargerReglages(): ReglagesLocaux | null {
  const lu = lire(CLE_REGLAGES);
  if (typeof lu !== 'object' || lu === null || !('noms' in lu) || !deuxNoms(lu.noms)) return null;
  return { noms: lu.noms, options: 'options' in lu ? lu.options : undefined };
}
