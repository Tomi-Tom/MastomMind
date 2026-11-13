/**
 * Le Train de nuit, en coordonnées de scène.
 *
 * Le hall de gare, le salon et la table sont composés une fois pour toutes en
 * 1920 × 1080, puis mis à l'échelle de la fenêtre : le plateau, la réserve, le
 * chevalet et la poinçonneuse sont toujours au même endroit, du salon à la fin
 * de la manche. C'est la continuité que Tom demande — une seule table, au même
 * endroit.
 *
 * Sous 0,6 (une fenêtre de moins de 1152 × 648), les marques passeraient sous
 * douze pixels : on garde alors la disposition souple, celle du téléphone.
 */

import { useEffect, useState } from 'react';

export const SCENE = { w: 1920, h: 1080 } as const;

export const ECHELLE_MIN = 0.6;

export function echelle(largeur: number, hauteur: number): number {
  return Math.min(largeur / SCENE.w, hauteur / SCENE.h);
}

export function trainPossible(largeur: number, hauteur: number): boolean {
  return echelle(largeur, hauteur) >= ECHELLE_MIN;
}

export interface Cadre {
  echelle: number;
  ox: number;
  oy: number;
  largeur: number;
  hauteur: number;
}

function mesurer(): Cadre {
  const largeur = typeof window === 'undefined' ? 1024 : window.innerWidth;
  const hauteur = typeof window === 'undefined' ? 768 : window.innerHeight;
  const e = echelle(largeur, hauteur);
  return { echelle: e, ox: (largeur - SCENE.w * e) / 2, oy: (hauteur - SCENE.h * e) / 2, largeur, hauteur };
}

/* Un seul abonnement à la taille de la fenêtre pour toute la page. */
let courant: Cadre | null = null;
const abonnes = new Set<(cadre: Cadre) => void>();

function surTaille(): void {
  courant = mesurer();
  for (const f of abonnes) f(courant);
}

/** La taille de la fenêtre et la mise à l'échelle de la scène. */
export function useCadre(): Cadre {
  const [cadre, setCadre] = useState<Cadre>(() => courant ?? mesurer());
  useEffect(() => {
    if (abonnes.size === 0) window.addEventListener('resize', surTaille);
    abonnes.add(setCadre);
    // La fenêtre a pu changer entre le premier rendu et l'abonnement.
    setCadre(mesurer());
    return () => {
      abonnes.delete(setCadre);
      if (abonnes.size === 0) window.removeEventListener('resize', surTaille);
    };
  }, []);
  return cadre;
}

/** Vrai si la fenêtre porte le Train en 16:9 ; sinon, la disposition souple. */
export function useTrain(): boolean {
  const { largeur, hauteur } = useCadre();
  return trainPossible(largeur, hauteur);
}

/* ------------------------------------------------------------------ */
/* La table du wagon-restaurant                                        */
/* ------------------------------------------------------------------ */

/** Le haut de la nappe : la fenêtre s'arrête juste au-dessus. */
export const NAPPE_Y = 222;

/** Les deux plateaux de voyage : le mien à gauche, celui de l'adversaire à droite. */
export const PLATEAU_MOI = { x: 240, y: 286 } as const;
export const PLATEAU_LUI = { x: 1300, y: 286 } as const;
/** L'adversaire est un peu plus loin : son plateau est un peu plus petit. */
export const ECHELLE_LUI = 0.9;
/** Le bas utile de la nappe pour un plateau. */
export const PLATEAU_BAS = 1056;

export interface Mesures {
  /** Hauteur d'une rangée. */
  rang: number;
  /** Diamètre d'un trou (et d'une fiche posée). */
  trou: number;
  /** Écart entre deux trous. */
  ecart: number;
  /** Diamètre d'une marque (pion noir ou blanc). */
  pin: number;
}

/**
 * Les mesures d'un plateau pour un nombre d'essais et de colonnes.
 *
 * Le plateau tient toujours entre son haut et le bas de la nappe, quel que
 * soit le réglage : dix essais donnent des rangées de 54 px, quinze les
 * resserrent. Une marque ne descend jamais sous 18 px à l'écran, même sur le
 * plateau de l'adversaire, plus petit (audit : les pastilles de 9 px étaient
 * illisibles).
 */
export function mesures(essais: number, colonnes: number, reduit = 1): Mesures {
  const n = Math.max(1, essais);
  // Rembourrage (20 + 22), volet du code (64 + 12), écart de 4 entre rangées.
  const dispo = (PLATEAU_BAS - PLATEAU_MOI.y) / reduit - 42 - 76 - (n - 1) * 4;
  const rang = Math.max(38, Math.min(56, Math.floor(dispo / n)));
  // Une fiche doit faire au moins 32 px réels à 1280 × 720 (échelle 0,667) :
  // 52 px de trou en quatre colonnes ; plus serré au-delà, pour tenir la nappe.
  const largeurMax = colonnes <= 4 ? 52 : colonnes === 5 ? 50 : 46;
  const trou = Math.min(largeurMax, rang - 4);
  const ecart = Math.round(trou * 0.2);
  const pinMin = Math.ceil(18 / reduit);
  const pin = Math.max(pinMin, Math.min(24, Math.floor((rang - 6) / 2)));
  return { rang, trou, ecart, pin };
}
