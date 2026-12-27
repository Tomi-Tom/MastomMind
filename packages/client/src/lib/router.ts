/**
 * Routage par fragment d'URL.
 *
 * Le fragment plutôt qu'un chemin : le client est un fichier statique, et un
 * lien d'invitation partagé par message doit s'ouvrir sans qu'aucun serveur
 * n'ait à connaître la route. `#/t/ABCD` suffit, et survit à un hébergement par
 * fonctions comme à un simple dossier servi tel quel.
 */

import { useSyncExternalStore } from 'react';

export type Route = { name: 'home' } | { name: 'local' } | { name: 'table'; code: string };

/**
 * Codes de table : quatre caractères.
 *
 * Le serveur n'en émet que des lettres, mais on accepte aussi les chiffres à la
 * lecture : mieux vaut laisser le serveur refuser un code inexistant que faire
 * croire à un lien cassé sur un caractère mal recopié.
 */
const TABLE_HASH = /^#\/t\/([A-Za-z0-9]{4})$/;

export const CODE_LENGTH = 4;

/** À deux sur le même appareil : une adresse à elle, pour survivre à un rechargement. */
const LOCAL_HASH = '#/local';

export function parseRoute(hash: string): Route {
  if (hash === LOCAL_HASH) return { name: 'local' };
  const match = TABLE_HASH.exec(hash);
  const code = match?.[1];
  if (code === undefined) return { name: 'home' };
  return { name: 'table', code: code.toUpperCase() };
}

export function tableHash(code: string): string {
  return `#/t/${code.toUpperCase()}`;
}

/** Adresse complète à partager pour rejoindre une table. */
export function invitationLink(code: string, origin: string): string {
  return `${origin}/${tableHash(code)}`;
}

export function goToTable(code: string): void {
  location.hash = tableHash(code);
}

export function goHome(): void {
  location.hash = '#/';
}

export function goToLocal(): void {
  location.hash = LOCAL_HASH;
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

/**
 * Route courante, recalculée à chaque changement de fragment.
 *
 * On mémorise la dernière route rendue pour renvoyer la même référence tant que
 * le fragment n'a pas changé : `useSyncExternalStore` compare par identité et
 * boucherait sur un objet neuf à chaque lecture.
 */
const HOME_ROUTE: Route = { name: 'home' };

let lastHash: string | null = null;
let lastRoute: Route = HOME_ROUTE;

function snapshot(): Route {
  const hash = location.hash;
  if (hash !== lastHash) {
    lastHash = hash;
    lastRoute = parseRoute(hash);
  }
  return lastRoute;
}

function homeSnapshot(): Route {
  return HOME_ROUTE;
}

export function useRoute(): Route {
  return useSyncExternalStore(subscribe, snapshot, homeSnapshot);
}
