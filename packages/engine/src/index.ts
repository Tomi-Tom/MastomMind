/**
 * Surface publique du moteur.
 *
 * Le serveur et le client n'importent que ce point d'entrée : ils ne doivent
 * jamais atteindre un module interne, sans quoi le contrat de `viewFor` — seul
 * chemin de sortie de l'état (R100, D15) — cesserait d'être vérifiable.
 */

export * from './types.js';
export * from './mark.js';
export * from './rng.js';
export * from './rules.js';
export * from './game.js';
export * from './views.js';
export * from './bot.js';
export * from './pacing.js';
export * from './protocol.js';
// Le transport : cadrage des messages et canal client. Il vit dans le moteur
// pour la même raison que le protocole — client et serveur en ont besoin à
// l'identique, et un cadrage qui diverge est un bogue qu'aucun test ne rattrape.
export * from './transport.js';
export * from './channel.js';
