/**
 * Le test qui compte : **le code secret ne part jamais vers celui qui doit le
 * deviner** (R98, R99, R100).
 *
 * Il n'inspecte pas `viewFor` — le moteur a ses propres tests pour ça — mais la
 * **charge utile réellement émise** par le serveur vers chaque siège : tout ce
 * que l'émetteur a reçu, message par message, pendant des matchs complets dans
 * les deux modes. Si un jour un champ est ajouté quelque part, s'il est diffusé
 * par erreur, ou si un `sync` part vers le mauvais socket, c'est ici que ça
 * casse.
 *
 * Les codes ne sont pas tirés par les robots mais **choisis par le test** :
 * deux codes distincts et connus. Une fuite se cherche alors par égalité
 * exacte, sans faux positif possible (deux joueurs ne peuvent pas composer le
 * même code par hasard), et la recherche est récursive : elle ne suppose rien
 * de la forme de la charge utile.
 */

import { describe, expect, it } from 'vitest';

import {
  chooseGuess,
  createSeededRng,
  type BotMemory,
  type RoomOptions,
  type SyncPayload,
} from '@mastommind/engine';

import { RoomManager } from './rooms.js';

const rng = createSeededRng(20260814);

/** Émetteur espion : il garde **tout** ce qui est parti, dans l'ordre. */
function makeSpy() {
  const seen: { socketId: string; payload: SyncPayload }[] = [];
  const last = new Map<string, SyncPayload>();
  const notices: string[] = [];
  const manager = new RoomManager({
    toSocket: (socketId, payload) => {
      // Copie : on garde l'objet tel qu'il était au moment de l'émission, même
      // si le serveur venait à le réutiliser.
      const frozen = JSON.parse(JSON.stringify(payload)) as SyncPayload;
      seen.push({ socketId, payload: frozen });
      last.set(socketId, frozen);
    },
    notice: (_socketId, message) => notices.push(message),
  });
  return { manager, seen, last, notices };
}

type Spy = ReturnType<typeof makeSpy>;

/** Deux codes distincts, valides quelles que soient les options du test. */
function codeFor(seat: number, options: RoomOptions): number[] {
  return Array.from(
    { length: options.colonnes },
    (_, index) => (index + seat * 2 + 1) % options.couleurs,
  );
}

/** Toute valeur atteignable dans une charge utile, sans hypothèse de forme. */
function walk(
  value: unknown,
  visit: (value: unknown, key: string | null) => void,
  key: string | null = null,
): void {
  visit(value, key);
  if (Array.isArray(value)) {
    for (const item of value) walk(item, visit, key);
    return;
  }
  if (typeof value === 'object' && value !== null) {
    for (const [name, item] of Object.entries(value)) walk(item, visit, name);
  }
}

function sameSequence(value: unknown, code: readonly number[]): boolean {
  return (
    Array.isArray(value) &&
    value.length === code.length &&
    value.every((item, index) => item === code[index])
  );
}

/**
 * Ce siège cherche-t-il encore le code composé par l'adversaire ?
 *
 * Tant que c'est le cas, ce code ne doit apparaître nulle part dans ce qu'il
 * reçoit. Il cesse de le chercher quand la manche se termine (R101) et, en mode
 * alterné, quand son temps de recherche est passé : le code du temps 1 est
 * alors révélé à tous, à celui qui l'a cherché comme à celui qui l'a composé
 * (R103, D13).
 */
function stillSeeking(view: NonNullable<SyncPayload['game']>): boolean {
  if (view.phase === 'round-over' || view.phase === 'match-over') return false;
  if (view.options.mode === 'alterne' && view.leg === 1) {
    const done = view.crackedIn[view.seat] !== null || view.exhausted[view.seat] === true;
    if (done) return false;
  }
  return true;
}

interface Audit {
  /** Charges utiles examinées alors que le destinataire cherchait encore. */
  guarded: number;
  /** Charges utiles où les codes étaient légitimement révélés. */
  revealed: number;
}

/**
 * Passe au crible tout ce qui est parti vers chaque siège.
 *
 * Les clés `guess` sont sautées : leur contenu appartient à son auteur, qui a
 * le droit de le relire (R106) comme le propriétaire du code visé (R105). Une
 * proposition **est** parfois égale au code — c'est ce qui s'appelle gagner. En
 * contrepartie, aucune proposition inventée ne peut s'y glisser : on vérifie
 * séparément que chaque proposition reçue a bien été jouée.
 */
function audit(spy: Spy, codes: readonly number[][], played: ReadonlySet<string>[]): Audit {
  const report: Audit = { guarded: 0, revealed: 0 };

  for (const { socketId, payload } of spy.seen) {
    const seat = socketId === 's0' ? 0 : 1;
    const other = 1 - seat;
    const target = codes[other] ?? [];
    const own = codes[seat] ?? [];

    // Aucune trace de l'état brut : `firstCoder` et `revealed` n'existent que
    // dans `GameState`. Les voir, ce serait que quelqu'un a contourné `viewFor`.
    walk(payload, (_value, key) => {
      expect(key === 'firstCoder' || key === 'revealed').toBe(false);
    });

    const view = payload.game;
    if (!view) continue;

    // Le destinataire est bien celui qu'on croit : un `sync` qui part au
    // mauvais socket serait la pire des fuites, et la plus discrète.
    expect(view.seat).toBe(seat);

    if (stillSeeking(view)) {
      expect(view.codes[other]).toBeNull();
      // Balayage récursif : le code cherché ne doit apparaître **nulle part**,
      // sous aucune clé, à aucune profondeur — ni dans la vue, ni dans la
      // table, ni dans les événements du lot.
      walk(payload, (value, key) => {
        if (key === 'guess') return;
        if (sameSequence(value, target)) {
          throw new Error(
            `fuite vers le siège ${String(seat)} : le code cherché ${JSON.stringify(target)} ` +
              `apparaît sous la clé « ${String(key)} » (phase ${view.phase})`,
          );
        }
      });
      report.guarded += 1;
    } else if (view.phase === 'round-over' || view.phase === 'match-over') {
      // La contrepartie : une fois la manche finie, tout est révélé (R101). Sans
      // ce contrôle, un serveur qui n'envoie jamais rien passerait le test.
      expect(view.codes[other]).toEqual(target);
      report.revealed += 1;
    }

    // Son propre code lui appartient dès qu'il l'a soumis (R104).
    if (view.submitted[seat] === true) expect(view.codes[seat]).toEqual(own);

    // Aucune proposition inventée : tout ce qu'il lit a été joué pour de bon.
    for (const attempt of view.myAttempts) {
      expect(played[seat]?.has(attempt.guess.join(','))).toBe(true);
    }
    for (const attempt of view.attemptsOnMyCode) {
      expect(played[other]?.has(attempt.guess.join(','))).toBe(true);
    }
  }

  return report;
}

/**
 * Joue un match entier à travers le serveur.
 *
 * Les codes viennent du test ; les propositions viennent du robot du moteur,
 * qui ne voit que la `GameView` du siège qu'il joue. Personne, ici, ne lit
 * l'état du serveur.
 */
function playMatch(options: Partial<RoomOptions>): {
  spy: Spy;
  codes: number[][];
  played: Set<string>[];
} {
  const spy = makeSpy();
  const host = spy.manager.createRoom('s0', 'Tom', options);
  spy.manager.joinRoom('s1', host.code, 'Zoé');
  spy.manager.startGame('s0');

  const settled = spy.last.get('s0')?.room.options;
  if (!settled) throw new Error('aucune option diffusée');
  const codes = [codeFor(0, settled), codeFor(1, settled)];
  expect(codes[0]).not.toEqual(codes[1]);

  const played = [new Set<string>(), new Set<string>()];
  const memory: (BotMemory | undefined)[] = [undefined, undefined];

  for (let step = 0; step < 5_000; step += 1) {
    if (spy.last.get('s0')?.room.status !== 'playing') break;
    let acted = false;
    for (const seat of [0, 1]) {
      const socket = `s${String(seat)}`;
      const view = spy.last.get(socket)?.game;
      if (!view) continue;
      if (view.canSubmitCode) {
        spy.manager.submitCode(socket, codes[seat]);
        acted = true;
      } else if (view.canGuess) {
        const chosen = chooseGuess(view, rng, memory[seat]);
        memory[seat] = chosen.memory;
        played[seat]?.add(chosen.guess.join(','));
        spy.manager.guess(socket, chosen.guess);
        acted = true;
      } else if (view.canReady) {
        spy.manager.ready(socket);
        acted = true;
      }
    }
    if (!acted) break;
  }

  expect(spy.last.get('s0')?.room.status).toBe('finished');
  return { spy, codes, played };
}

describe('le code cherché ne sort jamais du serveur', () => {
  it('duel simultané : aucun code adverse dans ce qui est émis (R98, R100)', () => {
    const { spy, codes, played } = playMatch({ mode: 'simultane', manches: 3 });
    const report = audit(spy, codes, played);
    // Le test doit avoir eu de quoi mordre : des dizaines d'états sous secret.
    expect(report.guarded).toBeGreaterThan(20);
    expect(report.revealed).toBeGreaterThan(0);
  });

  it('chacun son tour : le code du temps 2 reste secret pendant le temps 2 (R103)', () => {
    const { spy, codes, played } = playMatch({ mode: 'alterne', manches: 3 });
    const report = audit(spy, codes, played);
    expect(report.guarded).toBeGreaterThan(20);
    expect(report.revealed).toBeGreaterThan(0);
  });

  it('tient sur les plus grandes et les plus petites options', () => {
    for (const options of [
      { mode: 'simultane' as const, manches: 1, colonnes: 6, couleurs: 8, essais: 15 },
      { mode: 'alterne' as const, manches: 1, colonnes: 3, couleurs: 4, essais: 8, doublons: false },
    ]) {
      const { spy, codes, played } = playMatch(options);
      expect(audit(spy, codes, played).guarded).toBeGreaterThan(0);
    }
  });
});

describe('ce qui ne doit jamais transiter non plus', () => {
  it('ne révèle pas le code déjà soumis pendant qu’un joueur est absent (R137)', () => {
    const spy = makeSpy();
    const host = spy.manager.createRoom('s0', 'Tom', { mode: 'simultane' });
    spy.manager.joinRoom('s1', host.code, 'Zoé');
    spy.manager.startGame('s0');
    const options = spy.last.get('s0')?.room.options;
    if (!options) throw new Error('aucune option diffusée');

    const secret = codeFor(1, options);
    spy.manager.submitCode('s1', secret);
    spy.manager.disconnect('s1');

    // La table gèle : le code de l'absent ne devient pas public parce qu'il
    // n'est plus là. C'est justement le moment où il serait le plus tentant de
    // « débloquer » la situation en le montrant.
    const seenByHost = spy.seen.filter((entry) => entry.socketId === 's0');
    expect(seenByHost.length).toBeGreaterThan(0);
    for (const { payload } of seenByHost) {
      walk(payload, (value, key) => {
        if (key === 'guess') return;
        expect(sameSequence(value, secret)).toBe(false);
      });
      if (payload.game) expect(payload.game.codes[1]).toBeNull();
    }
    // Il sait seulement que l'autre a composé (R124) et qu'il est absent (R135).
    expect(spy.last.get('s0')?.game?.submitted).toEqual([false, true]);
    expect(spy.last.get('s0')?.room.players[1]?.disconnectedUntil).not.toBeNull();
  });

  it('ne diffuse ni jeton de reconnexion, ni vue du voisin', () => {
    const spy = makeSpy();
    const host = spy.manager.createRoom('s0', 'Tom', {});
    const guest = spy.manager.joinRoom('s1', host.code, 'Zoé');
    spy.manager.startGame('s0');

    for (const { socketId, payload } of spy.seen) {
      const text = JSON.stringify(payload);
      expect(text).not.toContain(socketId === 's0' ? guest.token : host.token);
      // Un joueur ne reçoit jamais que sa propre vue, jamais un tableau de vues.
      if (payload.game) expect(payload.game.seat).toBe(socketId === 's0' ? 0 : 1);
    }
  });

  it('ne laisse pas un message d’erreur raconter le code', () => {
    const spy = makeSpy();
    const host = spy.manager.createRoom('s0', 'Tom', {});
    spy.manager.joinRoom('s1', host.code, 'Zoé');
    spy.manager.startGame('s0');
    const options = spy.last.get('s0')?.room.options;
    if (!options) throw new Error('aucune option diffusée');
    const secret = codeFor(1, options);
    spy.manager.submitCode('s1', secret);
    spy.manager.submitCode('s0', codeFor(0, options));

    // Toutes les façons de se tromper : la réponse dit ce qui est refusé,
    // jamais ce qu'il aurait fallu jouer.
    const attempts: unknown[] = [[0, 1], [0, 1, 2, 99], 'rouge', null, [0.5, 1, 2, 3]];
    for (const bad of attempts) {
      try {
        spy.manager.guess('s0', bad);
        expect.unreachable('cette proposition devait être refusée');
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        expect(message).not.toContain(secret.join(''));
        expect(message).not.toContain(JSON.stringify(secret));
      }
    }
    for (const message of spy.notices) {
      expect(message).not.toContain(secret.join(''));
    }
  });
});
