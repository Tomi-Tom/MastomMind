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
 * douze pixels : on garde alors la disposition du téléphone (`poche/`).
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

/** Vrai si la fenêtre porte le Train en 16:9 ; sinon, `poche/`. */
export function useTrain(): boolean {
  const { largeur, hauteur } = useCadre();
  return trainPossible(largeur, hauteur);
}

/* ------------------------------------------------------------------ */
/* La table du wagon-restaurant                                        */
/* ------------------------------------------------------------------ */

/** Le haut des plateaux : la fenêtre s'arrête juste au-dessus. */
export const PLATEAU_Y = 196;
/** Le bas utile de la nappe pour un plateau. */
export const PLATEAU_BAS = 1060;
/** Le bord gauche de mon plateau, et le bord droit du sien. */
export const PLATEAU_MOI_X = 282;
export const PLATEAU_LUI_X = 1890;
/** Ce qu'un plateau ajoute à ses rangées : rembourrage, en-tête, logement. */
const TETE = 176;
const ENTRE_RANGS = 4;

export interface Mesures {
  /** Hauteur d'une rangée. */
  rang: number;
  /** Diamètre d'un trou (et d'une fiche posée). */
  trou: number;
  /** Écart entre deux trous. */
  ecart: number;
  /** Diamètre d'une marque (pion noir ou blanc) ; 0 : les chiffres suffisent. */
  pin: number;
  /** Largeur du plateau entier. */
  largeur: number;
}

/**
 * Les mesures d'un plateau pour un nombre d'essais et de colonnes.
 *
 * Le plateau tient toujours entre son haut et le bas de la nappe, quel que
 * soit le réglage. Les deux plateaux ont la même taille : celui de l'adversaire
 * se lit aussi bien que le mien. À cinq colonnes et plus, les pions laissent
 * leur place aux fiches — les deux chiffres, eux, sont toujours là.
 */
export function mesures(essais: number, colonnes: number): Mesures {
  const n = Math.max(1, essais);
  const dispo = PLATEAU_BAS - PLATEAU_Y - TETE - (n - 1) * ENTRE_RANGS;
  const rang = Math.max(38, Math.min(62, Math.floor(dispo / n)));
  const largeurMax = colonnes <= 4 ? 52 : colonnes === 5 ? 50 : 46;
  const trou = Math.min(largeurMax, rang - 6);
  const ecart = Math.round(trou * 0.2);
  const pin = colonnes > 4 ? 0 : Math.min(26, Math.floor((rang - 8) / 2));
  // Rembourrages, numéro, trous, pions, puis les deux colonnes du verdict.
  const largeur =
    32 + 20 + 40 + 12 + (colonnes * trou + (colonnes - 1) * ecart) + 16 + (pin === 0 ? 0 : 2 * pin + 16) + 184;
  return { rang, trou, ecart, pin, largeur };
}
