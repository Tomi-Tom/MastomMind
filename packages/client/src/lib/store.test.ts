/**
 * Ce que le magasin raconte d'une manche réclamée et d'un code tiré par le
 * serveur : les annonces du bandeau, et ce qu'il retient pour l'écran de fin.
 */

import { beforeEach, describe, expect, it } from 'vitest';

import {
  createGame,
  createSeededRng,
  DEFAULT_OPTIONS,
  viewFor,
  type PlayerInfo,
  type RoomView,
  type SyncPayload,
} from '@mastommind/engine';

import { codeTireAuHasard, useStore } from './store.js';

const joueur = (seat: number, name: string): PlayerInfo => ({
  id: `p${String(seat)}`,
  name,
  seat,
  connected: true,
  isHost: seat === 0,
  isBot: false,
  standIn: false,
  disconnectedUntil: null,
});

function room(patch: Partial<RoomView> = {}): RoomView {
  return {
    code: 'ABCD',
    status: 'playing',
    options: DEFAULT_OPTIONS,
    hostId: 'p0',
    minPlayers: 2,
    maxPlayers: 2,
    players: [joueur(0, 'Tom'), joueur(1, 'Margot')],
    reconnectGraceMs: 60_000,
    deadlines: [null, null],
    deadlineDurationMs: null,
    claimableAt: [null, null],
    claimedBy: null,
    ...patch,
  };
}

function payload(r: RoomView): SyncPayload {
  const state = createGame({ options: DEFAULT_OPTIONS }, createSeededRng(7));
  return { room: r, game: viewFor(state, 0), events: [], serverNow: 1_000 };
}

beforeEach(() => {
  useStore.getState().reset();
  useStore.setState({ announcements: [], claimed: null });
});

describe('manche réclamée', () => {
  it('siffle une fois quand la réclamation commence, pas à chaque sync ni au rechargement', () => {
    const coups: unknown[] = [];
    const ecoute = (event: Event) => coups.push((event as CustomEvent).detail);
    window.addEventListener('mastommind:sifflet', ecoute);
    const store = useStore.getState();
    store.applyState(payload(room({ claimedBy: 1 }))); // rechargement en pleine réclamation
    store.applyState(payload(room()));
    store.applyState(payload(room({ claimedBy: 0, deadlines: [null, 61_000] })));
    store.applyState(payload(room({ claimedBy: 0, deadlines: [null, 61_000] })));
    window.removeEventListener('mastommind:sifflet', ecoute);
    expect(coups).toEqual([{ seat: 0 }]);
    // Le serveur l'annonce lui-même aux deux joueurs : pas de doublon au bandeau.
    expect(useStore.getState().announcements).toHaveLength(0);
  });

  it('dit « manche réclamée » à la fin, et retient qui l’a réclamée', () => {
    const store = useStore.getState();
    store.applyState(payload(room()));
    store.playBeat({
      event: { type: 'round-over', round: 2, winner: 0, codes: [[0, 1, 2, 3], [3, 2, 1, 0]], claimedBy: 0 },
      reveal: [],
      hold: 1,
    });
    const state = useStore.getState();
    expect(state.claimed).toEqual({ round: 2, seat: 0 });
    const annonce = state.announcements.at(-1);
    expect(annonce?.text).toBe('Tom remporte la manche 2');
    expect(annonce?.detail).toMatch(/réclamée/);
  });

  it('oublie la réclamation à la manche suivante', () => {
    const store = useStore.getState();
    store.playBeat({
      event: { type: 'round-over', round: 1, winner: 0, codes: [[0, 1, 2, 3], [3, 2, 1, 0]], claimedBy: 0 },
      reveal: [],
      hold: 1,
    });
    store.playBeat({ event: { type: 'round-started', round: 2, codersSeat: [0, 1] }, reveal: [], hold: 1 });
    expect(useStore.getState().claimed).toBeNull();
  });
});

describe('code tiré par le serveur', () => {
  it('reconnaît l’avis AUTO_CODE et le dit en clair', () => {
    useStore.getState().receiveNotice({ message: 'brut', tone: 'info', code: 'AUTO_CODE' });
    const [avis] = useStore.getState().notices;
    expect(avis?.message).toMatch(/tiré.*hasard/);
    expect(avis?.tone).toBe('info');
  });

  it('ne dit pas « a scellé son code » d’un code tiré par le serveur', () => {
    const store = useStore.getState();
    store.applyState(payload(room({ autoCoded: [true, false] })));
    store.playBeat({ event: { type: 'code-submitted', seat: 0 }, reveal: [], hold: 1 });
    store.playBeat({ event: { type: 'code-submitted', seat: 1 }, reveal: [], hold: 1 });
    expect(useStore.getState().announcements.map((a) => a.text)).toEqual([
      'Code de Tom tiré au hasard',
      'Margot a scellé son code',
    ]);
  });

  it('laisse passer tel quel tout autre avis', () => {
    useStore.getState().receiveNotice({ message: 'Margot a rejoint la table', tone: 'info' });
    expect(useStore.getState().notices.at(-1)?.message).toBe('Margot a rejoint la table');
  });
});

describe('codeTireAuHasard', () => {
  it('lit `autoCoded` par siège, quel que soit l’ordre de `players`', () => {
    const r = room({ players: [joueur(1, 'Margot'), joueur(0, 'Tom')], autoCoded: [false, true] });
    expect(codeTireAuHasard(r, 1)).toBe(true);
    expect(codeTireAuHasard(r, 0)).toBe(false);
  });

  it('se tait face à un serveur qui ne le dit pas', () => {
    expect(codeTireAuHasard(room(), 0)).toBe(false);
    expect(codeTireAuHasard(null, 0)).toBe(false);
  });
});
