import { describe, expect, it } from 'vitest';

import {
  createGame,
  createSeededRng,
  DEFAULT_OPTIONS,
  eventHoldMs,
  PACE,
  revealSchedule,
  viewFor,
  type GameEvent,
  type RoomView,
  type SyncPayload,
} from '@mastommind/engine';

import { REDUCED_TEMPO } from '../anim/tokens.js';
import { createSyncQueue, expand, type Beat, type Scheduler } from './queue.js';

const room: RoomView = {
  code: 'ABCD',
  status: 'playing',
  options: DEFAULT_OPTIONS,
  hostId: 'host',
  minPlayers: 2,
  maxPlayers: 2,
  players: [],
  reconnectGraceMs: 60_000,
  deadlines: [null, null],
  deadlineDurationMs: null,
};

/** Charge utile réelle : la vue de partie vient du moteur, pas d'un objet bricolé. */
function payload(events: GameEvent[]): SyncPayload {
  const state = createGame({ options: DEFAULT_OPTIONS }, createSeededRng(7));
  return { room, game: viewFor(state, 0), events, serverNow: 1_000 };
}

const guessMade = (seat: number, index: number): GameEvent => ({
  type: 'guess-made',
  seat,
  guess: [0, 1, 2, 3],
  mark: { exact: 1, colour: 2 },
  index,
});

describe('expand', () => {
  it('termine toujours par un battement de clôture, même sans évènement', () => {
    expect(expand(payload([]))).toEqual<Beat[]>([{ event: null, reveal: [], hold: 0 }]);
  });

  it('révèle la proposition d’index i comme la i+1-ième de son siège (R12)', () => {
    const beats = expand(payload([guessMade(1, 0), guessMade(1, 1)]));
    expect(beats.slice(0, 2).map((beat) => beat.reveal)).toEqual([
      [{ seat: 1, count: 1 }],
      [{ seat: 1, count: 2 }],
    ]);
  });

  it('tient une proposition le temps du tempo partagé : pions, pastilles, chiffres, lecture', () => {
    const [beat] = expand(payload([guessMade(0, 0)]));
    expect(beat?.hold).toBe(revealSchedule(4).holdMs);
    // 1 200 ms à 4 colonnes : le battement que le serveur prête au récit.
    expect(beat?.hold).toBe(1_200);
  });

  it('cale la durée d’une proposition sur sa largeur', () => {
    const six: GameEvent = { type: 'guess-made', seat: 0, guess: [0, 1, 2, 3, 4, 5], mark: { exact: 1, colour: 2 }, index: 0 };
    const [beat] = expand(payload([six]));
    expect(beat?.hold).toBe(revealSchedule(6).holdMs);
  });

  it('prend chaque temps de pose au moteur, le même que celui du serveur', () => {
    const events: GameEvent[] = [
      { type: 'code-submitted', seat: 0 },
      { type: 'round-started', round: 1, codersSeat: [0, 1] },
      { type: 'code-cracked', seat: 1, attempts: 4 },
      { type: 'attempts-exhausted', seat: 0 },
      { type: 'round-over', round: 1, winner: 1, codes: [[0, 1, 2, 3], [3, 2, 1, 0]] },
      { type: 'match-over', winner: 1, scores: [0, 1] },
    ];
    const beats = expand(payload(events));
    expect(beats.slice(0, -1).map((beat) => beat.hold)).toEqual(
      events.map((event) => eventHoldMs(event, DEFAULT_OPTIONS.colonnes)),
    );
    expect(beats[2]?.hold).toBe(PACE.codeCrackedMs);
  });

  it('remet les deux historiques à zéro à l’ouverture d’une manche', () => {
    const beats = expand(
      payload([{ type: 'round-started', round: 2, codersSeat: [0, 1] }]),
    );
    expect(beats[0]?.reveal).toEqual([
      { seat: 0, count: 0 },
      { seat: 1, count: 0 },
    ]);
  });

  it('ne révèle rien sur les évènements qui n’ajoutent pas de ligne', () => {
    const beats = expand(
      payload([
        { type: 'code-submitted', seat: 0 },
        { type: 'code-cracked', seat: 1, attempts: 4 },
        { type: 'round-over', round: 1, winner: 1, codes: [[0, 1, 2, 3], [3, 2, 1, 0]] },
      ]),
    );
    expect(beats).toHaveLength(4);
    expect(beats.every((beat) => beat.reveal.length === 0)).toBe(true);
  });

  it('comprime le tempo sans jamais supprimer une étape', () => {
    const events = [guessMade(0, 0), { type: 'code-cracked', seat: 0, attempts: 1 } as const];
    const full = expand(payload(events));
    const reduced = expand(payload(events), REDUCED_TEMPO);
    expect(reduced).toHaveLength(full.length);
    expect(reduced[1]?.hold).toBe(Math.round(PACE.codeCrackedMs * REDUCED_TEMPO));
  });

  it('ne descend jamais un temps de pose à zéro, si comprimé soit-il', () => {
    const beats = expand(payload([{ type: 'code-submitted', seat: 0 }]), 0.00001);
    expect(beats[0]?.hold).toBeGreaterThanOrEqual(1);
  });
});

/** Planificateur manuel : le test avance le temps, pas l'horloge. */
function manualScheduler(): { scheduler: Scheduler; runAll: () => void } {
  const pending: (() => void)[] = [];
  const scheduler: Scheduler = (run) => {
    pending.push(run);
    return () => {
      const index = pending.indexOf(run);
      if (index >= 0) pending.splice(index, 1);
    };
  };
  const runAll = () => {
    let guard = 0;
    while (pending.length > 0 && guard < 100) {
      const next = pending.shift();
      guard += 1;
      if (next) next();
    }
  };
  return { scheduler, runAll };
}

describe('createSyncQueue', () => {
  it('pose l’état avant de jouer les battements, et rend la main à la fin', () => {
    const order: string[] = [];
    const { scheduler, runAll } = manualScheduler();
    const queue = createSyncQueue(
      {
        applyState: () => order.push('state'),
        playBeat: (beat) => order.push(beat.event?.type ?? 'close'),
        setSyncing: (syncing) => order.push(syncing ? 'busy' : 'idle'),
      },
      { scheduler },
    );

    queue.push(payload([guessMade(0, 0), { type: 'code-cracked', seat: 0, attempts: 1 }]));
    runAll();

    expect(order).toEqual([
      'busy',
      'state',
      'guess-made',
      'code-cracked',
      'close',
      'idle',
    ]);
  });

  it('empile les charges utiles au lieu de les jouer en même temps', () => {
    const { scheduler, runAll } = manualScheduler();
    const played: string[] = [];
    const queue = createSyncQueue(
      { applyState: () => undefined, playBeat: (beat) => played.push(beat.event?.type ?? 'close'), setSyncing: () => undefined },
      { scheduler },
    );

    queue.push(payload([guessMade(0, 0)]));
    queue.push(payload([guessMade(1, 0)]));
    expect(queue.pending()).toBe(1);
    runAll();
    expect(played).toEqual(['guess-made', 'close', 'guess-made', 'close']);
    expect(queue.pending()).toBe(0);
  });

  it('vide la file sans jouer la suite : changement de table, coupure', () => {
    const { scheduler, runAll } = manualScheduler();
    const played: string[] = [];
    const queue = createSyncQueue(
      { applyState: () => undefined, playBeat: (beat) => played.push(beat.event?.type ?? 'close'), setSyncing: () => undefined },
      { scheduler },
    );

    queue.push(payload([guessMade(0, 0), guessMade(0, 1), guessMade(0, 2)]));
    queue.clear();
    runAll();
    expect(played).toEqual(['guess-made']);
    expect(queue.pending()).toBe(0);
  });
});
