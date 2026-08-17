/**
 * Le magasin des tables, adossé au stockage d'un Durable Object.
 *
 * ## Pourquoi une clé par table
 *
 * Un instantané d'un seul tenant serait plus simple à écrire, mais une valeur
 * du stockage est plafonnée à 128 Kio : au-delà d'une poignée de tables en
 * cours, l'écriture serait refusée — et elle le serait justement quand le jeu
 * marche bien. Une clé par table lève ce plafond et, au passage, ne réécrit que
 * ce qui a bougé.
 *
 * Le gestionnaire, lui, ne sait rien de tout ça : il donne un instantané
 * complet, ce magasin en tire la différence. C'est ce qui lui permet de rester
 * synchrone et identique en mémoire, sur Node et ici.
 *
 * ## Ce que ces octets contiennent
 *
 * Les codes secrets, et les jetons de reconnexion. C'est de l'état serveur, au
 * même titre que le `GameState` dont il sort : il vit dans le stockage de
 * l'objet, que rien ne rend joignable de l'extérieur. Aucun chemin ne mène
 * d'ici à un client — le seul qui parle de la partie est `RoomManager.broadcast`,
 * et il ne connaît que `viewFor` (R100, D15).
 */

import {
  SNAPSHOT_VERSION,
  type RoomsSnapshot,
  type RoomStore,
  type StoredRoom,
} from '@mastommind/server';

const ROOM_PREFIX = 'room:';
const VERSION_KEY = 'meta:version';

export class DurableRoomStore implements RoomStore {
  /** Ce qui est déjà sur le disque, par code : sert à n'écrire que le neuf. */
  private readonly written = new Map<string, string>();
  /**
   * Les écritures se suivent au lieu de se croiser.
   *
   * L'objet est monofilaire, mais `save` ne s'attend pas : deux rangements
   * lancés coup sur coup pourraient sinon s'appliquer dans le désordre, et la
   * table finirait dans un état plus ancien que le précédent.
   */
  private queue: Promise<void> = Promise.resolve();

  constructor(private readonly storage: DurableObjectStorage) {}

  /**
   * Relit ce qui avait été rangé.
   *
   * Une version inconnue est **effacée** plutôt que devinée : mieux vaut
   * repartir de tables vides que manipuler à l'aveugle un état dont on ne sait
   * plus la forme. Ce sont des codes secrets.
   */
  async load(): Promise<RoomsSnapshot> {
    const version = await this.storage.get<number>(VERSION_KEY);
    if (version !== undefined && version !== SNAPSHOT_VERSION) {
      await this.storage.deleteAll();
    }

    const entries = await this.storage.list<StoredRoom>({ prefix: ROOM_PREFIX });
    const rooms: StoredRoom[] = [];
    for (const [key, room] of entries) {
      rooms.push(room);
      this.written.set(key.slice(ROOM_PREFIX.length), JSON.stringify(room));
    }
    return { version: SNAPSHOT_VERSION, savedAt: Date.now(), rooms };
  }

  save(snapshot: RoomsSnapshot): void {
    this.queue = this.queue.then(() => this.write(snapshot)).catch((error: unknown) => {
      // Un stockage en panne ne doit jamais faire tomber une partie en cours :
      // au pire, on perd la reprise après redémarrage.
      console.error('Rangement impossible :', error);
    });
  }

  private async write(snapshot: RoomsSnapshot): Promise<void> {
    if (this.written.size === 0) await this.storage.put(VERSION_KEY, SNAPSHOT_VERSION);

    const alive = new Set<string>();
    for (const room of snapshot.rooms) {
      alive.add(room.code);
      const serialized = JSON.stringify(room);
      // Rien n'a bougé : ne pas réécrire, c'est autant de disque et de latence
      // épargnés à chaque diffusion.
      if (this.written.get(room.code) === serialized) continue;
      await this.storage.put(ROOM_PREFIX + room.code, room);
      this.written.set(room.code, serialized);
    }

    for (const code of [...this.written.keys()]) {
      if (alive.has(code)) continue;
      await this.storage.delete(ROOM_PREFIX + code);
      this.written.delete(code);
    }
  }
}
