/**
 * La seconde preuve : une table qui survit au redémarrage du serveur.
 *
 * Un audit l'avait relevé — MastomMind perdait toutes ses tables au moindre
 * redéploiement, et les joueurs, devenus absents malgré eux, voyaient leur
 * match donné perdu par forfait. Le Durable Object range son état dans son
 * propre stockage ; encore faut-il le vérifier autrement qu'en le lisant.
 *
 * La sonde se joue en deux temps, séparés par un vrai arrêt du serveur :
 *
 *     MASTOMMIND_CHANNEL_URL=ws://127.0.0.1:8787/ws npx tsx src/smoke-persistence.ts pose
 *     # … on arrête et on relance le Worker …
 *     MASTOMMIND_CHANNEL_URL=ws://127.0.0.1:8787/ws npx tsx src/smoke-persistence.ts reprends
 *
 * Le premier temps ouvre une table, lance un match et scelle un code ; le
 * second revient avec son jeton et vérifie trois choses : la table est là, le
 * code composé avant l'arrêt est toujours le sien, et **celui de l'adversaire
 * est toujours secret**. Une restauration qui révélerait les codes serait pire
 * que la perte qu'elle répare.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { WebSocket } from 'ws';

import {
  Channel,
  type JoinResult,
  type SocketLike,
  type SyncPayload,
} from '@mastommind/engine';

/** Ce que le premier temps laisse au second. Rien de secret : un code, un jeton. */
interface Trace {
  url: string;
  code: string;
  playerId: string;
  token: string;
  mine: number[];
  seat: number;
}

const TRACE = join(tmpdir(), 'mastommind-persistance.json');

function fail(message: string): never {
  console.error(`ÉCHEC : ${message}`);
  process.exit(1);
}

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

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

interface Probe {
  channel: Channel;
  last: SyncPayload | null;
}

async function open(url: string): Promise<Probe> {
  const probe: Probe = { channel: new Channel(() => adapt(url)), last: null };
  probe.channel.on('sync', (payload) => {
    probe.last = payload;
  });
  for (let tries = 0; tries < 200 && !probe.channel.connected; tries += 1) await wait(50);
  if (!probe.channel.connected) fail(`connexion impossible à ${url}`);
  return probe;
}

async function pose(url: string): Promise<void> {
  const probe = await open(url);
  const table = await probe.channel.request<JoinResult>('room:create', {
    name: 'Sentinelle',
    options: { mode: 'simultane', manches: 3, colonnes: 4, couleurs: 6, essais: 8 },
  });
  // Un robot en face : la table est complète, le match peut partir, et personne
  // n'a besoin d'attendre un second humain le temps de la manœuvre.
  await probe.channel.request('room:add-bot', {});
  await probe.channel.request('room:start', {});
  await wait(300);

  const seat = probe.last?.game?.seat ?? -1;
  if (seat < 0) fail('aucune partie reçue après le lancement');
  const mine = [0, 1, 2, 3];
  await probe.channel.request('game:submit-code', { code: mine });
  await wait(300);

  const trace: Trace = {
    url,
    code: table.code,
    playerId: table.playerId,
    token: table.token,
    mine,
    seat,
  };
  writeFileSync(TRACE, JSON.stringify(trace, null, 2));

  // Le rangement est différé pour regrouper les rafales : on laisse la fenêtre
  // passer avant de couper, sinon on éprouverait la vitesse du disque et non la
  // persistance.
  await wait(2_000);
  console.log(`Table ${table.code} ouverte au siège ${String(seat)}, code scellé.`);
  console.log('Arrêtez le serveur, relancez-le, puis rejouez la sonde avec « reprends ».');
  probe.channel.close();
  process.exit(0);
}

async function reprends(url: string): Promise<void> {
  let trace: Trace;
  try {
    trace = JSON.parse(readFileSync(TRACE, 'utf8')) as Trace;
  } catch {
    return fail(`aucune trace en ${TRACE} : jouez d’abord « pose »`);
  }

  const probe = await open(url);
  const back = await probe.channel
    .request<JoinResult>('room:join', {
      code: trace.code,
      name: 'Sentinelle',
      token: trace.token,
    })
    .catch((error: Error) => {
      return fail(`la table ${trace.code} n’a pas survécu : ${error.message}`);
    });

  if (back.playerId !== trace.playerId) fail('le jeton a ouvert une autre place');
  await wait(300);

  const room = probe.last?.room;
  const game = probe.last?.game;
  if (!room || !game) fail('la table est revenue sans état');
  if (room.status !== 'playing') fail(`le match n’est plus en cours (${room.status})`);
  if (game.seat !== trace.seat) fail('le siège a changé au passage');

  // Son code est toujours le sien (R104), et il n'a pas été retiré au passage.
  if (JSON.stringify(game.codes[trace.seat]) !== JSON.stringify(trace.mine)) {
    fail('le code scellé avant l’arrêt n’a pas été retrouvé');
  }
  // Et celui d'en face est toujours secret : relire un état ne le révèle pas.
  const other = 1 - trace.seat;
  if (game.codes[other] !== null && game.phase !== 'round-over' && game.phase !== 'match-over') {
    fail('la restauration a révélé le code adverse');
  }

  console.log('');
  console.log(`Table ${trace.code} retrouvée après redémarrage.`);
  console.log(`  siège          : ${String(game.seat)} (inchangé)`);
  console.log(`  code scellé    : retrouvé`);
  console.log(`  code adverse   : toujours secret`);
  console.log(`  manche         : ${String(game.round)}, phase ${game.phase}`);
  console.log('');
  console.log('Un redéploiement ne coûte plus la table.');
  probe.channel.close();
  process.exit(0);
}

const url = process.env.MASTOMMIND_CHANNEL_URL ?? '';
if (url === '') fail('MASTOMMIND_CHANNEL_URL est obligatoire : la sonde éprouve un serveur debout');

const phase = process.argv[2] ?? 'pose';
const run = phase === 'reprends' ? reprends : pose;
run(url).catch((error: unknown) => {
  fail(error instanceof Error ? error.message : String(error));
});
