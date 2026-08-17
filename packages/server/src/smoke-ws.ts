/**
 * Scénario de bout en bout sur le canal natif — et **contrôle de fuite sur la
 * trame elle-même**.
 *
 * Il vérifie ce que les tests unitaires ne peuvent pas : qu'un vrai client
 * parle bien au serveur à travers le nouveau transport, accusés compris — y
 * compris les refus qui portent un code machine (R120).
 *
 * Mais il fait surtout une chose que `leak.test.ts` ne fait pas, et qui est la
 * raison d'être de cette sonde : `leak.test.ts` inspecte ce que l'*émetteur* a
 * reçu, c'est-à-dire des objets, avant tout transport. Ici on lit les **octets
 * effectivement reçus par chaque client**, avant même de les décoder. Si un
 * jour la façade envoyait un `sync` à la mauvaise connexion, ou diffusait à la
 * table au lieu de viser un siège, le test unitaire ne verrait rien et
 * celui-ci mordrait (R98, R100).
 *
 * Sans adresse, il monte le serveur Node local ; avec, il éprouve un serveur
 * déjà debout — un Durable Object local ou déployé :
 *
 *     MASTOMMIND_CHANNEL_URL=wss://… npx tsx packages/server/src/smoke-ws.ts
 */

import { WebSocket } from 'ws';

import {
  Channel,
  CHANNEL_PATH,
  type GameView,
  type JoinResult,
  type RoomOptions,
  type SocketLike,
  type SyncPayload,
} from '@mastommind/engine';

import { createMastomMindServer } from './app.js';

function fail(message: string): never {
  console.error(`ÉCHEC : ${message}`);
  process.exit(1);
}

/**
 * Un client de laboratoire : le canal, plus le journal des octets reçus.
 *
 * Le journal est tenu **avant** le décodage. C'est indispensable : une fuite
 * qui passerait par un champ que le client ignore resterait invisible si l'on
 * n'inspectait que les objets décodés.
 */
interface Probe {
  channel: Channel;
  frames: string[];
  last: SyncPayload | null;
  /** Rang de la première trame qui révèle légitimement les codes (R101). */
  revealAt: number | null;
}

function adapt(url: string, frames: string[]): SocketLike {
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
    const raw = String(event.data);
    frames.push(raw);
    like.onmessage?.({ data: raw });
  };
  return like;
}

function openProbe(url: string): Probe {
  const frames: string[] = [];
  const probe: Probe = {
    channel: new Channel(() => adapt(url, frames)),
    frames,
    last: null,
    revealAt: null,
  };
  probe.channel.on('sync', (payload) => {
    probe.last = payload;
    const phase = payload.game?.phase;
    if (probe.revealAt === null && (phase === 'round-over' || phase === 'match-over')) {
      // La trame qui vient d'être journalisée est celle qui révèle : on garde
      // sous surveillance tout ce qui la précède, et rien d'autre.
      probe.revealAt = frames.length - 1;
    }
  });
  return probe;
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Attend qu'une condition sur la vue devienne vraie, ou renonce. */
async function until(probe: Probe, ready: (view: GameView) => boolean, what: string): Promise<GameView> {
  for (let tries = 0; tries < 200; tries += 1) {
    const view = probe.last?.game;
    if (view && ready(view)) return view;
    await wait(50);
  }
  return fail(`attente trop longue : ${what}`);
}

async function main(): Promise<void> {
  const external = process.env.MASTOMMIND_CHANNEL_URL;
  let server: ReturnType<typeof createMastomMindServer> | null = null;
  let url: string;

  if (external !== undefined && external.length > 0) {
    url = external;
  } else {
    process.env.MASTOMMIND_NATIVE_CHANNEL = '1';
    server = createMastomMindServer();
    await new Promise<void>((resolve) => server?.listen(0, resolve));
    const address = server.address();
    if (address === null || typeof address === 'string') fail('port introuvable');
    url = `ws://127.0.0.1:${String(address.port)}${CHANNEL_PATH}`;
  }
  console.log(`Serveur visé : ${url}`);

  const tom = openProbe(url);
  const zoe = openProbe(url);
  while (!tom.channel.connected || !zoe.channel.connected) await wait(25);
  console.log('Canaux ouverts');

  // Options choisies pour que la manche se termine par épuisement des essais et
  // non par une trouvaille : on veut mesurer la période *sous secret*, la plus
  // longue possible.
  const options: RoomOptions = {
    mode: 'simultane',
    manches: 1,
    colonnes: 4,
    couleurs: 6,
    essais: 8,
    doublons: true,
  };

  const table = await tom.channel.request<JoinResult>('room:create', { name: 'Tom', options });
  console.log(`Table ${table.code} créée`);
  await zoe.channel.request<JoinResult>('room:join', { code: table.code, name: 'Zoé' });
  await tom.channel.request('room:start', {});
  await wait(200);

  const opening = tom.last;
  if (!opening?.game) fail('aucune partie reçue après le lancement');
  if (opening.room.players.length !== 2) fail('la table devrait compter deux joueurs');
  console.log('Partie lancée à deux joueurs humains');

  // Deux codes distincts, connus de la sonde, et qu'aucune proposition ci-après
  // ne peut égaler par accident.
  const codes: number[][] = [
    [0, 1, 2, 3],
    [4, 5, 0, 1],
  ];
  const seatOf = (probe: Probe): number => probe.last?.game?.seat ?? -1;

  for (const probe of [tom, zoe]) {
    const seat = seatOf(probe);
    if (seat < 0) fail('siège inconnu');
    await probe.channel.request('game:submit-code', { code: codes[seat] });
  }
  await wait(200);
  console.log('Codes scellés de part et d’autre');

  // Un refus doit revenir **avec son code machine** : c'est lui qui permet à
  // l'écran de distinguer « mauvaise longueur » de « pas la bonne phase ».
  const refus = await tom.channel.request('game:guess', { guess: [0, 1] }).then(
    () => null,
    (error: Error & { code?: string }) => ({ message: error.message, code: error.code }),
  );
  if (refus === null) fail('une proposition de deux colonnes aurait dû être refusée');
  if (refus.code === undefined) fail('le code du refus s’est perdu en route');
  console.log(`Refus transmis : « ${refus.message} » (code : ${refus.code})`);

  // Huit propositions volontairement fausses de chaque côté, et toutes
  // distinctes : personne ne trouve, les essais s'épuisent, la manche se clôt
  // et les codes se révèlent alors — et alors seulement (R101).
  for (let round = 0; round < options.essais; round += 1) {
    const guess = [Math.floor(round / 6), 0, 0, round % 6];
    for (const probe of [tom, zoe]) {
      const view = probe.last?.game;
      if (view?.canGuess !== true) continue;
      await probe.channel.request('game:guess', { guess });
    }
    await wait(60);
  }

  const end = await until(
    tom,
    (view) => view.phase === 'round-over' || view.phase === 'match-over',
    'la manche ne s’est jamais close',
  );
  console.log(`Manche close (phase ${end.phase})`);

  // ── le contrôle qui compte ────────────────────────────────────────────
  let guarded = 0;
  for (const [name, probe] of [
    ['Tom', tom],
    ['Zoé', zoe],
  ] as const) {
    const seat = seatOf(probe);
    const target = codes[1 - seat] ?? [];
    const needle = JSON.stringify(target);
    if (probe.revealAt === null) fail(`${name} n’a jamais vu la manche se clore`);
    const under = probe.frames.slice(0, probe.revealAt);
    if (under.length === 0) fail(`${name} n’a reçu aucune trame sous secret`);
    for (const [index, raw] of under.entries()) {
      if (raw.includes(needle)) {
        fail(
          `fuite sur la trame ${String(index)} vers ${name} : le code cherché ${needle} ` +
            `circule alors que la manche est encore en cours`,
        );
      }
    }
    guarded += under.length;

    // La contrepartie : une fois la manche finie, tout est révélé (R101). Sans
    // ce contrôle, un serveur qui n'enverrait jamais rien passerait la sonde.
    const revealed = probe.last?.game?.codes[1 - seat];
    if (JSON.stringify(revealed) !== needle) {
      fail(`${name} aurait dû voir le code adverse une fois la manche close`);
    }
  }

  console.log('');
  console.log(`Trames inspectées sous secret : ${String(guarded)}`);
  console.log('Aucun code adverse sur le fil avant la révélation.');
  console.log('Tout est vert.');

  tom.channel.close();
  zoe.channel.close();
  server?.close();
  process.exit(0);
}

main().catch((error: unknown) => {
  fail(error instanceof Error ? error.message : String(error));
});
