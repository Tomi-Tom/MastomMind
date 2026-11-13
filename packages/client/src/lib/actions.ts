/** Actions utilisateur : le seul endroit du client qui parle au serveur. */

import type { BotLevel, JoinResult, RoomOptions } from '@mastommind/engine';

import { forgetToken, loadToken, saveName, saveToken } from './identity.js';
import { refusReclamation } from './reclamation.js';
import { goHome, goToTable } from './router.js';
import { request } from './socket.js';
import { useStore } from './store.js';

/**
 * Une seule action de jeu à la fois.
 *
 * Sans ce garde-fou, un double clic — ou la touche Entrée maintenue — part deux
 * fois, et la seconde revient en « ce n'est pas à vous de jouer ». Le verrou
 * porte une échéance plutôt qu'un simple drapeau : un drapeau resté bloqué
 * interdirait de jouer pour le reste du match, sans rien dire.
 */
const ACTION_LOCK_MS = 8_000;
let busyUntil = 0;

function notify(error: unknown): void {
  const message = error instanceof Error ? error.message : 'Action impossible';
  useStore.getState().pushNotice(message, 'error');
}

/** Exécute une action et signale l'échec au joueur sans casser l'interface. */
async function run<T>(task: () => Promise<T>): Promise<T | undefined> {
  try {
    return await task();
  } catch (error) {
    notify(error);
    return undefined;
  }
}

/** Comme `run`, mais ignore l'appel si une action de jeu est déjà en vol. */
async function runOnce<T>(task: () => Promise<T>): Promise<T | undefined> {
  if (Date.now() < busyUntil) return undefined;
  busyUntil = Date.now() + ACTION_LOCK_MS;
  try {
    return await run(task);
  } finally {
    busyUntil = 0;
  }
}

export async function createTable(
  name: string,
  options: RoomOptions,
): Promise<string | undefined> {
  saveName(name);
  const result = await run(() =>
    request<'room:create', JoinResult>('room:create', { name, options }),
  );
  if (result === undefined) return undefined;
  saveToken(result.code, result.token);
  useStore.getState().setPlayerId(result.playerId);
  goToTable(result.code);
  return result.code;
}

export async function joinTable(code: string, name: string): Promise<string | undefined> {
  saveName(name);
  const normalized = code.trim().toUpperCase();
  const token = loadToken(normalized);
  const result = await run(() =>
    request<'room:join', JoinResult>('room:join', {
      code: normalized,
      name,
      // `token` absent plutôt que `undefined` : le serveur distingue « je
      // reviens » de « j'arrive », et une clé présente à vide brouillerait ça.
      ...(token === undefined ? {} : { token }),
    }),
  );
  if (result === undefined) return undefined;
  saveToken(result.code, result.token);
  useStore.getState().setPlayerId(result.playerId);
  goToTable(result.code);
  return result.code;
}

/** À deux, changer de place ne peut vouloir dire qu'une chose : échanger. */
export const chooseSeat = (seat: number) =>
  run(() => request<'room:seat', null>('room:seat', { seat }));

export const addBot = (seat: number, level?: BotLevel) =>
  run(() =>
    request<'room:add-bot', null>('room:add-bot', level === undefined ? { seat } : { seat, level }),
  );

/** Change le niveau du robot assis à `seat` : au salon, par l'hôte seul. */
export const setBotLevel = (level: BotLevel, seat: number) =>
  run(() => request<'room:bot-level', null>('room:bot-level', { level, seat }));

export const removeBot = (seat: number) =>
  run(() => request<'room:remove-bot', null>('room:remove-bot', { seat }));

export const updateOptions = (options: RoomOptions) =>
  run(() => request<'room:options', null>('room:options', { options }));

export const startGame = () => run(() => request<'room:start', null>('room:start', {}));

export const rematch = () => run(() => request<'room:rematch', null>('room:rematch', {}));

/** Sceller son code. Le serveur ne le rediffuse jamais tel quel (R124). */
export const submitCode = (code: number[]) =>
  runOnce(() => request<'game:submit-code', null>('game:submit-code', { code }));

/** Proposer. Le serveur estampille l'ordre d'arrivée : c'est lui qui arbitre (R75, R76). */
export const guess = (values: number[]) =>
  runOnce(() => request<'game:guess', null>('game:guess', { guess: values }));

/** Demander la manche suivante ; elle part quand les deux l'ont demandée (R97, D16). */
export const ready = () => runOnce(() => request<'game:ready', null>('game:ready', {}));

/** Abandon explicite : même effet qu'un délai dépassé (R140). */
/**
 * Réclamer la manche à un adversaire qui ne propose plus (R73 bis, R81 bis).
 * Les refus attendus (trop tôt, plus rien à réclamer, déjà réclamée) sont dits
 * en clair, sans alarme : ce sont des courses normales avec l'adversaire.
 */
export async function claimRound(): Promise<boolean> {
  try {
    await request<'game:claim', null>('game:claim', {});
    return true;
  } catch (error) {
    const { message, tone } = refusReclamation(error);
    useStore.getState().pushNotice(message, tone);
    return false;
  }
}

export const resign = () => run(() => request<'game:resign', null>('game:resign', {}));

export async function leaveTable(): Promise<void> {
  const code = useStore.getState().room?.code;
  await run(() => request<'room:leave', null>('room:leave', {}));
  // On part volontairement : garder le jeton ferait reprendre la place tout
  // seul au prochain chargement du lien, ce qui n'est pas ce qu'on a demandé.
  if (code !== undefined) forgetToken(code);
  useStore.getState().reset();
  goHome();
}
