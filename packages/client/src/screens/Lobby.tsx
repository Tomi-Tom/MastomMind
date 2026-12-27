/**
 * Le salon : qui joue, et à quoi.
 *
 * C'est l'écran qui décide du match. L'hôte règle, son adversaire lit. Les
 * options se figent au lancement et pour tout le match (R14, D21), donc c'est
 * ici, et seulement ici, qu'on en discute.
 */

import type { JSX } from 'react';

import type { RoomView } from '@mastommind/engine';

import { SalonPoche } from '../poche/SalonPoche.js';
import { useTrain } from '../train/geometrie.js';
import { SalonTrain } from '../train/SalonTrain.js';

export function Lobby({ room }: { room: RoomView }): JSX.Element {
  return useTrain() ? <SalonTrain room={room} /> : <SalonPoche room={room} />;
}
