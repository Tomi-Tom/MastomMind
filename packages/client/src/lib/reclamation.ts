/**
 * « Réclamer la manche » (R73 bis, R81 bis), côté écran.
 *
 * Le cas : l'un n'a plus rien à faire — à sec en simultané, codeur en alterné —
 * et l'autre, toujours connecté, ne propose plus. Au bout de `CLAIM_IDLE_MS`
 * (2 min), le serveur ouvre `claimableAt[siège]` ; le premier peut alors
 * envoyer `game:claim`. L'adversaire a `CLAIM_GRACE_MS` (60 s) pour proposer :
 * son échéance arrive dans `deadlines`, comme une échéance de composition.
 *
 * **Attention aux index** : `claimableAt` est indexé par siège, `deadlines`
 * suit l'ordre de `players` (`deadlineForSeat` fait la traduction).
 */

import { useEffect, useState } from 'react';

import { opponentOf, type RoomView } from '@mastommind/engine';

import { deadlineForSeat } from './store.js';

export type Reclamation =
  /** Rien à réclamer (ou serveur trop ancien pour le dire). */
  | { etat: 'aucune' }
  /** On pourra réclamer à `at`, dans l'horloge du serveur. */
  | { etat: 'bientot'; at: number }
  /** Le bouton « Réclamer la manche » est ouvert. */
  | { etat: 'possible' }
  /** J'ai réclamé : l'adversaire a jusqu'à `deadline` pour proposer. */
  | { etat: 'en-cours'; adversaire: number; deadline: number | null }
  /** On me réclame la manche : je dois proposer avant `deadline`. */
  | { etat: 'contre-moi'; par: number; deadline: number | null };

/** Où en est la réclamation de la manche, pour le siège `seat`, à `serverNow`. */
export function reclamation(room: RoomView, seat: number, serverNow: number): Reclamation {
  if (room.status !== 'playing') return { etat: 'aucune' };
  const par = room.claimedBy ?? null;
  if (par !== null) {
    if (par === seat) {
      const adversaire = opponentOf(seat);
      return { etat: 'en-cours', adversaire, deadline: deadlineForSeat(room, adversaire) };
    }
    return { etat: 'contre-moi', par, deadline: deadlineForSeat(room, seat) };
  }
  const at = room.claimableAt?.[seat] ?? null;
  if (at === null) return { etat: 'aucune' };
  return serverNow >= at ? { etat: 'possible' } : { etat: 'bientot', at };
}

/** Un refus de `game:claim`, dit en clair. */
export function refusReclamation(error: unknown): { message: string; tone: 'info' | 'error' } {
  const code = (error as { code?: unknown } | null)?.code;
  switch (code) {
    case 'CLAIM_TOO_EARLY':
      return { message: 'Trop tôt : le contrôleur laisse encore un peu de temps à votre adversaire.', tone: 'info' };
    case 'NOTHING_TO_CLAIM':
      return { message: 'Plus rien à réclamer : votre adversaire vient de jouer.', tone: 'info' };
    case 'ALREADY_CLAIMED':
      return { message: 'La manche est déjà réclamée : le compte à rebours court.', tone: 'info' };
    default:
      return { message: error instanceof Error ? error.message : 'Action impossible', tone: 'error' };
  }
}

/**
 * La réclamation, recalculée au fil du temps : le bouton doit apparaître
 * quand `serverNow` dépasse `claimableAt`, sans attendre un nouveau `sync`.
 */
export function useReclamation(room: RoomView, seat: number, offset: number | null): Reclamation {
  const at = room.claimableAt?.[seat] ?? null;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (at === null) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [at]);
  return reclamation(room, seat, now + (offset ?? 0));
}
