/**
 * Le peu d'audio dont MastomMind a besoin, et il est entièrement fabriqué ici.
 *
 * Pas un fichier son : tout sort d'oscillateurs et de bruit filtré. Cela pèse
 * zéro octet livré, se règle au demi-ton près, et évite la question des
 * licences — qui, ailleurs dans la collection, a déjà coûté assez cher pour
 * qu'on préfère l'éviter par construction. Le modèle est celui de Tartotom
 * (`packages/client/src/audio/moteur.ts`), avec une différence de fond.
 *
 * **Le contexte n'appartient pas à ce module.** Un onglet n'a droit qu'à un
 * petit nombre d'`AudioContext`, et en ouvrir un par jeu est le meilleur moyen
 * de se retrouver muet au sixième de la collection. MastomMind ouvre donc ses
 * sons sur celui de `@tombp/arcade`, sous un sous-bus à lui : le volume de
 * l'utilisateur, réglé une fois pour les onze jeux sous `tombp.volume`, porte
 * sur le bus commun et emporte les nôtres avec lui.
 *
 * Le contexte ne s'ouvre qu'au premier geste du joueur : un navigateur refuse
 * de démarrer un `AudioContext` sans interaction, et le créer trop tôt le
 * laisse suspendu pour toute la partie.
 */

import { bus as busCommun, contexte as contexteCommun, deverrouiller } from '@tombp/arcade';

/** Le sous-bus du jeu, branché sous celui du paquet. */
let sortie: GainNode | null = null;

/**
 * Le niveau propre du jeu, sous le volume de l'utilisateur.
 *
 * Un seul nombre, et pas une copie du volume : le paquet applique déjà
 * `plafond × volume` sur son bus, et refaire le calcul ici le mettrait au
 * carré — à 0,35, le jeu serait quatre fois plus discret que les bruitages
 * communs qui l'entourent.
 */
const NIVEAU_JEU = 0.9;

let actif = true;

/**
 * Rend le contexte partagé, en l'ouvrant si le geste le permet, et garantit
 * que le sous-bus du jeu y est branché. `null` si le navigateur n'a pas
 * d'`AudioContext` (c'est le cas de jsdom) ou si aucun geste n'a encore eu
 * lieu.
 *
 * **À appeler dans le gestionnaire d'un vrai geste, sans rien d'asynchrone
 * avant** : sur iOS Safari, une continuation `await` entre l'évènement et
 * l'ouverture perd le jeton du geste, et le déblocage échoue en silence.
 */
export function reveiller(): AudioContext | null {
  const ctx = deverrouiller();
  if (!ctx) return null;

  const maitre = busCommun();
  if (!maitre) return null;

  // `sortie.context !== ctx` couvre le cas d'un contexte fermé puis rouvert :
  // un nœud d'un contexte mort ne se rebranche pas, il se refabrique.
  if (!sortie || sortie.context !== ctx) {
    sortie = ctx.createGain();
    sortie.gain.value = actif ? NIVEAU_JEU : 0;
    sortie.connect(maitre);
  }
  return ctx;
}

/** Le bus sur lequel brancher un son du jeu. `null` tant que rien n'est ouvert. */
export function bus(): GainNode | null {
  reveiller();
  return sortie;
}

/**
 * Aligne le son du jeu sur le réglage partagé.
 *
 * Deux choses, et la seconde est une rustine assumée :
 *
 *  - couper le sous-bus du jeu quand l'utilisateur coupe le son ;
 *  - **rafraîchir le bus du paquet.** `@tombp/arcade` ne pose son gain que
 *    dans `deverrouiller()`, appelé au clic du bouton *avant* que la bascule
 *    ait écrit la nouvelle valeur : ses propres bruitages s'en sortent parce
 *    qu'ils relisent `localStorage` note par note, mais un oscillateur déjà
 *    branché, lui, continuerait à l'ancien volume. On rappelle donc
 *    `deverrouiller()`, qui relit la valeur désormais écrite — et jamais
 *    avant qu'un geste ait ouvert le contexte, sinon on en créerait un
 *    suspendu pour rien.
 */
export function synchroniserVolume(volume: number, muet: boolean): void {
  actif = !muet && volume > 0;

  const ctx = contexteCommun();
  if (!ctx) return;

  deverrouiller();
  if (sortie) {
    sortie.gain.setTargetAtTime(actif ? NIVEAU_JEU : 0, ctx.currentTime, 0.05);
  }
}

/**
 * Une réserve de bruit blanc, fabriquée une fois.
 *
 * Chaque bruitage percussif en rejoue un extrait à une vitesse différente ;
 * refabriquer une seconde de bruit à chaque pion posé coûterait plus cher que
 * tout le reste du rendu réuni.
 */
let reserveBruit: AudioBuffer | null = null;

export function bruitBlanc(ctx: AudioContext): AudioBuffer {
  if (reserveBruit && reserveBruit.sampleRate === ctx.sampleRate) return reserveBruit;

  const taille = Math.floor(ctx.sampleRate * 1.2);
  const tampon = ctx.createBuffer(1, taille, ctx.sampleRate);
  const donnees = tampon.getChannelData(0);
  // Un générateur à état, pour que le bruit soit le même d'une session à l'autre.
  let etat = 123456789;
  for (let i = 0; i < taille; i += 1) {
    etat = (Math.imul(etat, 1664525) + 1013904223) >>> 0;
    donnees[i] = etat / 2147483648 - 1;
  }
  reserveBruit = tampon;
  return tampon;
}

/**
 * Attendre le premier geste du joueur avant de faire quoi que ce soit
 * d'audible.
 *
 * Sans cela, Chrome refuse le contexte et écrit un avertissement dans la
 * console **par note programmée**. Ce n'est pas seulement du bruit dans le
 * journal : c'est du travail fait pour rien, et un journal encombré est un
 * journal qu'on ne lit plus quand une vraie erreur y tombe.
 */
export function auPremierGeste(action: () => void): () => void {
  if (typeof window === 'undefined') return () => undefined;

  let fait = false;
  const evenements = ['pointerdown', 'keydown', 'touchstart'] as const;
  const retirer = () => {
    for (const nom of evenements) window.removeEventListener(nom, declencher);
  };
  function declencher() {
    if (fait) return;
    fait = true;
    retirer();
    reveiller();
    action();
  }

  for (const nom of evenements) window.addEventListener(nom, declencher, { passive: true });
  return retirer;
}

/** Le joueur a-t-il déjà touché la page ? Un contexte ouvert le prouve. */
export function audioDebloque(): boolean {
  const ctx = contexteCommun();
  return ctx !== null && ctx.state === 'running';
}

/**
 * Débranche le jeu du bus commun.
 *
 * On ne ferme pas le contexte : il ne nous appartient pas, et le hub comme le
 * bouton de son continuent de s'en servir après que cet écran est parti.
 */
export function endormir(): void {
  sortie?.disconnect();
  sortie = null;
  reserveBruit = null;
}
