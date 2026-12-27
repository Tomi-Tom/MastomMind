/**
 * La partie : la table du wagon-restaurant, ou la même tenue dans la main.
 */

import type { JSX } from 'react';

import type { RoomView } from '@mastommind/engine';

import { useStore } from '../lib/store.js';
import { TablePoche } from '../poche/TablePoche.js';
import { useTrain } from '../train/geometrie.js';
import { TableTrain } from '../train/TableTrain.js';

export function Duel({ room }: { room: RoomView }): JSX.Element {
  const train = useTrain();
  const game = useStore((state) => state.game);
  // La table peut être « en partie » une fraction de seconde avant que la vue
  // n'arrive : on ne montre pas une grille vide, on dit qu'on attend.
  if (game === null) {
    return (
      <p className="ouverture" role="status">
        Ouverture de la partie…
      </p>
    );
  }
  return train ? <TableTrain room={room} game={game} /> : <TablePoche room={room} game={game} />;
}
