/**
 * Scénario de bout en bout, en réseau réel.
 *
 * Le script monte le vrai serveur, ouvre un port éphémère, et y branche de
 * vrais clients du canal natif qui jouent des matchs complets. Rien n'est simulé :
 * même montage HTTP, même canal, mêmes accusés de réception, mêmes vues par
 * joueur qu'en production.
 *
 * Trois scénarios s'enchaînent sur le même serveur :
 *   1. un duel simultané entre deux clients ;
 *   2. une revanche en mode alterné, sur la même table ;
 *   3. une partie en solo contre le robot du serveur.
 *
 * Les clients ne s'appuient que sur ce que le serveur leur envoie : leur propre
 * `GameView`, passée au robot du moteur. Si les matchs vont au bout dans ces
 * conditions, la vue par joueur suffit à jouer et le protocole tient debout.
 *
 * À chaque `sync` reçu, le client vérifie lui-même qu'il ne voit pas le code
 * qu'il cherche (R98) : le contrôle de fuite a lieu à l'arrivée sur le fil, pas
 * dans un test qui inspecte une fonction.
 *
 * Usage : `npx tsx packages/server/src/smoke.ts`
 */

import type { AddressInfo } from 'node:net';

import { WebSocket } from 'ws';

import {
  Channel,
  CHANNEL_PATH,
  chooseAction,
  createSeededRng,
  type BotMemory,
  type ClientToServerEvents,
  type GameView,
  type JoinResult,
  type RoomOptions,
  type SocketLike,
  type SyncPayload,
} from '@mastommind/engine';

import { createMastomMindServer } from './app.js';

// Le robot du serveur réfléchit pour le confort des joueurs ; en CI, ce confort
// est du temps mort. Posé avant tout appel, la valeur est lue à chaque décision.
process.env.MASTOMMIND_BOT_DELAY_MS ??= '1';

/** Budget d'un match. Largement au-dessus de ce qui s'observe. */
const BUDGET_MS = 60_000;

interface Player {
  name: string;
  socket: Channel;
  seat: number;
  last: SyncPayload | null;
  memory: BotMemory | undefined;
  acting: boolean;
  actions: number;
  /** Charges utiles vérifiées alors que le code cherché était encore secret. */
  guarded: number;
}

/** Une demande, et son refus rendu lisible : le code machine suit le message. */
async function emit<E extends keyof ClientToServerEvents, T>(
  socket: Channel,
  event: E,
  payload: Parameters<ClientToServerEvents[E]>[0],
): Promise<T> {
  try {
    return await socket.request<T>(event, payload);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const code = (error as { code?: string }).code;
    throw new Error(`${message}${code ? ` [${code}]` : ''}`);
  }
}

/** Le `WebSocket` de Node, présenté comme le canal l'attend. */
function adapt(url: string): SocketLike {
  const socket = new WebSocket(url);
  const like: SocketLike = {
    send: (data) => socket.send(data),
    close: () => socket.close(),
    onopen: null,
    onclose: null,
    onmessage: null,
    onerror: null,
  };
  socket.onopen = () => like.onopen?.();
  socket.onclose = () => like.onclose?.();
  socket.onerror = () => like.onerror?.();
  socket.onmessage = (event: { data: unknown }) => {
    like.onmessage?.({ data: String(event.data) });
  };
  return like;
}

function connect(url: string): Promise<Channel> {
  const socket = new Channel(() => adapt(url));
  return new Promise((resolve) => {
    socket.on('connect', () => resolve(socket));
  });
}

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Contrôle de fuite côté client (R98).
 *
 * Le client sait ce qu'il cherche : le code composé par l'autre siège. Tant
 * qu'il le cherche, ce code doit valoir `null` dans tout ce qu'il reçoit. En
 * mode alterné, le code du temps 1 lui est légitimement révélé une fois qu'il
 * a fini de le chercher (R103).
 */
function checkNoLeak(player: Player, view: GameView): void {
  const other = 1 - view.seat;
  const done =
    view.options.mode === 'alterne' &&
    view.leg === 1 &&
    (view.crackedIn[view.seat] !== null || view.exhausted[view.seat]);
  if (view.phase === 'round-over' || view.phase === 'match-over' || done) return;
  if (view.codes[other] !== null) {
    throw new Error(
      `FUITE : ${player.name} (siège ${String(view.seat)}) reçoit le code cherché ` +
        `${JSON.stringify(view.codes[other])} en phase ${view.phase}`,
    );
  }
  player.guarded += 1;
}

/** Nombre d'actions envoyées par tous, pour le compte rendu. */
function totalActions(players: readonly Player[]): number {
  return players.reduce((sum, player) => sum + player.actions, 0);
}

async function main(): Promise<void> {
  const server = createMastomMindServer();
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address() as AddressInfo | null;
  if (!address) throw new Error('le serveur n’écoute nulle part');
  const url = `ws://127.0.0.1:${String(address.port)}${CHANNEL_PATH}`;
  console.log(`Serveur d'essai sur ${url}`);

  const players: Player[] = [];
  let failure: Error | null = null;

  /**
   * Joue dès que la vue le permet. Le pilotage est évènementiel : on réagit au
   * `sync`, jamais à une horloge, sinon le scénario mesurerait la latence de
   * son propre sondage plutôt que celle du serveur.
   */
  const pump = async (player: Player): Promise<void> => {
    if (player.acting || failure) return;
    const view = player.last?.game;
    if (!view || player.last?.room.status !== 'playing') return;

    const step = chooseAction(view, createSeededRng(Date.now() + player.seat), player.memory);
    player.memory = step.memory ?? undefined;
    if (!step.action) return;

    player.acting = true;
    try {
      switch (step.action.type) {
        case 'submit-code':
          await emit(player.socket, 'game:submit-code', { code: step.action.code });
          break;
        case 'guess':
          await emit(player.socket, 'game:guess', { guess: step.action.guess });
          break;
        case 'ready':
          await emit(player.socket, 'game:ready', {});
          break;
      }
      player.actions += 1;
    } catch (error) {
      // En duel, la manche peut basculer pendant l'aller-retour : la
      // proposition arrivée après coup est refusée, et c'est la règle (R72,
      // R117). Tout autre refus, en revanche, est un vrai problème.
      const message = error instanceof Error ? error.message : String(error);
      if (!/WRONG_PHASE|NO_ATTEMPTS_LEFT|Aucune partie/.test(message)) {
        failure = new Error(`${player.name} : ${message}`);
      }
    } finally {
      player.acting = false;
    }
    // L'état a pu changer pendant l'aller-retour : on repasse.
    await pump(player);
  };

  const attach = (player: Player): void => {
    player.socket.on('sync', (payload) => {
      player.last = payload;
      if (payload.game) {
        player.seat = payload.game.seat;
        try {
          checkNoLeak(player, payload.game);
        } catch (error) {
          failure = error instanceof Error ? error : new Error(String(error));
        }
      }
      void pump(player);
    });
    player.socket.on('notice', (payload) => {
      console.log(`  · ${player.name} : ${payload.message}`);
    });
  };

  for (const name of ['Tom', 'Zoé']) {
    const socket = await connect(url);
    const player: Player = {
      name,
      socket,
      seat: players.length,
      last: null,
      memory: undefined,
      acting: false,
      actions: 0,
      guarded: 0,
    };
    attach(player);
    players.push(player);
  }

  const host = players[0];
  const guest = players[1];
  if (!host || !guest) throw new Error('clients manquants');

  /** Attend la fin du match courant, ou explose. */
  const awaitMatch = async (label: string, watched: readonly Player[]): Promise<SyncPayload> => {
    const started = Date.now();
    for (;;) {
      if (failure) throw failure;
      const done = watched.find((player) => player.last?.room.status === 'finished');
      if (done?.last) {
        const elapsed = Date.now() - started;
        console.log(
          `${label} : terminé en ${String(elapsed)} ms (${String(totalActions(watched))} actions)`,
        );
        return done.last;
      }
      if (Date.now() - started > BUDGET_MS) {
        throw new Error(`${label} : match non terminé après ${String(BUDGET_MS / 1000)} s`);
      }
      await sleep(20);
      for (const player of watched) void pump(player);
    }
  };

  const report = (label: string, payload: SyncPayload): void => {
    const view = payload.game;
    if (!view) throw new Error(`${label} : aucune vue de partie`);
    if (view.phase !== 'match-over') throw new Error(`${label} : le match n'est pas clos`);
    if (view.winner === null) throw new Error(`${label} : match terminé sans vainqueur`);
    if (payload.room.status !== 'finished') throw new Error(`${label} : table non terminée`);
    if (payload.serverNow <= 0) throw new Error(`${label} : horodatage serveur absent`);
    const total = view.scores.reduce((sum, score) => sum + score, 0);
    console.log(
      `  vainqueur : siège ${String(view.winner)} — score ${JSON.stringify(view.scores)} ` +
        `en ${String(total)} manche(s), manche ${String(view.round)}`,
    );
  };

  // ── 1. duel simultané ───────────────────────────────────────────────────
  const options: Partial<RoomOptions> = {
    mode: 'simultane',
    manches: 3,
    colonnes: 4,
    couleurs: 6,
    essais: 10,
  };
  const created = await emit<'room:create', JoinResult>(host.socket, 'room:create', {
    name: host.name,
    options,
  });
  console.log(`Table ${created.code} créée (duel simultané, match en 3)`);
  await emit<'room:join', JoinResult>(guest.socket, 'room:join', {
    code: created.code,
    name: guest.name,
  });
  await emit(host.socket, 'room:start', {});
  report('Duel simultané', await awaitMatch('Duel simultané', players));

  // ── 2. revanche en mode alterné ─────────────────────────────────────────
  await emit(host.socket, 'room:rematch', {});
  if (host.last?.room.status !== 'lobby') throw new Error('La revanche n’a pas rouvert le salon');
  await emit(host.socket, 'room:options', {
    options: { mode: 'alterne', manches: 3, colonnes: 4, couleurs: 6, essais: 10 },
  });
  for (const player of players) player.memory = undefined;
  await emit(host.socket, 'room:start', {});
  console.log('Revanche lancée en mode alterné');
  const second = await awaitMatch('Chacun son tour', players);
  report('Chacun son tour', second);
  if (second.game?.options.mode !== 'alterne') throw new Error('Le mode n’a pas été appliqué');

  // ── 3. solo contre le robot ─────────────────────────────────────────────
  await emit(host.socket, 'room:leave', {});
  await emit(guest.socket, 'room:leave', {});
  const solo: Player = {
    name: 'Solo',
    socket: await connect(url),
    seat: 0,
    last: null,
    memory: undefined,
    acting: false,
    actions: 0,
    guarded: 0,
  };
  attach(solo);
  const soloRoom = await emit<'room:create', JoinResult>(solo.socket, 'room:create', {
    name: solo.name,
    options: { mode: 'simultane', manches: 1, colonnes: 4, couleurs: 6, essais: 10 },
  });
  // Le contrat impose un siège : l'humain occupe le 0, le robot prend le 1.
  await emit(solo.socket, 'room:add-bot', { seat: 1 });
  console.log(`Table ${soloRoom.code} : un humain, un robot`);
  await emit(solo.socket, 'room:start', {});
  const third = await awaitMatch('Solo contre le robot', [solo]);
  report('Solo contre le robot', third);
  if (third.room.players.filter((player) => player.isBot).length !== 1) {
    throw new Error('Le robot a disparu de la table');
  }

  const guarded = [...players, solo].reduce((sum, player) => sum + player.guarded, 0);
  console.log(`Aucune fuite : ${String(guarded)} charges utiles reçues sous secret et vérifiées`);
  // Un contrôle qui ne s'exécute jamais est un contrôle qui ment : on exige que
  // le scénario ait vraiment traversé des états sous secret.
  if (guarded < 25) throw new Error('Trop peu de charges utiles vérifiées : contrôle sans valeur');

  for (const player of [...players, solo]) player.socket.disconnect();
  server.close();
  console.log('Tout est vert.');
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
