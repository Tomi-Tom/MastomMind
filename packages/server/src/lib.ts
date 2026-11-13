/**
 * Ce que le paquet serveur offre à qui veut l'héberger.
 *
 * Séparé de `index.ts`, qui lance un processus : un Worker n'ouvre pas de port,
 * il importe ces pièces et les branche à son propre transport. **Rien ici ne
 * dépend d'Express, de Socket.IO ni d'un serveur HTTP** — c'est exactement ce
 * qui permet au Durable Object d'importer le salon sans embarquer un serveur
 * Node qu'il ne saurait pas démarrer.
 */

export {
  ChannelIO,
  SILENCE_SWEEP_MS,
  type ChannelIOOptions,
  type ChannelSession,
  type ChannelSocket,
  type ShimSocket,
} from './channel-io.js';
export { wireGame, type MinimalIO, type Wired } from './wire.js';
export {
  RoomError,
  RoomManager,
  SNAPSHOT_VERSION,
  type Emitter,
  type RoomsSnapshot,
  type RoomStore,
  type StoredPlayer,
  type StoredRoom,
} from './rooms.js';
