/**
 * Les volets à palettes : le tableau des départs, puis celui des arrivées.
 *
 * Chaque case a quatre demi-volets (haut et bas, fixes et mobiles). Pour
 * passer d'un caractère au suivant, le demi-volet du haut tombe (il s'écrase
 * vers sa charnière), puis celui du bas se déplie. Deux `scaleY` en 2D, pas de
 * `rotateX` en perspective : à 70 ms par demi-volet l'œil ne fait pas la
 * différence, et le rendu logiciel, lui, la fait — c'est la rafale 3D de la
 * maquette qui tombait à 25 i/s sans carte graphique.
 *
 * Une seule boucle d'animation pour toute la page : chaque case reçoit sa
 * suite de caractères et son heure de départ, et la boucle les fait tourner
 * au pas de 140 ms. Les animations passent par `Element.animate` (aucune
 * relecture forcée de la mise en page entre deux cases). React ne rend la
 * case qu'une fois ; le défilement écrit directement dans le DOM.
 *
 * Le nombre de battements suit le palier (3 en Économie, 5 en Équilibré, 7 en
 * Splendide) ; en mouvement réduit, le caractère final est posé d'emblée.
 */

import { memo, useEffect, useRef, type CSSProperties, type JSX } from 'react';

import { qualite } from '../lib/qualite/index.js';

const ALPHA = " ABCDEFGHIJKLMNOPQRSTUVWXYZÀÉÈ0123456789:·'-,.";
const PAS_MS = 140;
const DEMI_MS = 70;

interface Tache {
  case: HTMLElement;
  suite: string[];
  depart: number;
  rang: number;
  fin?: (() => void) | undefined;
}

const taches = new Set<Tache>();
let boucle: number | null = null;

function demis(el: HTMLElement): HTMLElement[] {
  return Array.from(el.children) as HTMLElement[];
}

/** N'écrit que les demi-volets qui changent : chaque écriture repeint un glyphe. */
function ecrire(el: HTMLElement, h: string, b: string, v1: string, v2: string): void {
  const [eh, eb, e1, e2] = demis(el);
  const poser = (d: HTMLElement | undefined, ch: string) => {
    const i = d?.firstElementChild;
    if (i && i.textContent !== ch) i.textContent = ch;
  };
  poser(eh, h);
  poser(eb, b);
  poser(e1, v1);
  poser(e2, v2);
}

/*
 * Les animations en cours, par case. `getAnimations()` force un recalcul de
 * style à chaque appel : sur la rafale du tableau, c'était 600 ms de profil.
 */
const enCours = new WeakMap<HTMLElement, Animation[]>();

function annuler(el: HTMLElement): void {
  const anims = enCours.get(el);
  if (anims === undefined) return;
  for (const a of anims) a.cancel();
  enCours.delete(el);
}

/** Pose un caractère sans animation. */
export function fixer(el: HTMLElement, ch: string): void {
  annuler(el);
  ecrire(el, ch, ch, ch, ch);
  el.dataset.ch = ch;
}

/** Un battement : l'ancien caractère tombe, le nouveau se déplie. */
function battre(el: HTMLElement, nouveau: string): void {
  const ancien = el.dataset.ch ?? ' ';
  const [, , v1, v2] = demis(el);
  ecrire(el, nouveau, ancien, ancien, nouveau);
  el.dataset.ch = nouveau;
  if (typeof v1?.animate !== 'function' || v2 === undefined) {
    fixer(el, nouveau);
    return;
  }
  annuler(el);
  const haut = v1.animate([{ transform: 'scaleY(1)' }, { transform: 'scaleY(0)' }], {
    duration: DEMI_MS,
    easing: 'ease-in',
    fill: 'forwards',
  });
  const bas = v2.animate([{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }], {
    duration: DEMI_MS,
    delay: DEMI_MS,
    easing: 'ease-out',
    fill: 'backwards',
  });
  enCours.set(el, [haut, bas]);
  bas.onfinish = () => {
    if (el.dataset.ch === nouveau) fixer(el, nouveau);
  };
}

function tourner(t: number): void {
  for (const tache of taches) {
    while (tache.rang < tache.suite.length && t >= tache.depart + tache.rang * PAS_MS) {
      battre(tache.case, tache.suite[tache.rang] ?? ' ');
      tache.rang += 1;
    }
    if (tache.rang >= tache.suite.length) {
      taches.delete(tache);
      tache.fin?.();
    }
  }
  boucle = taches.size > 0 ? requestAnimationFrame(tourner) : null;
}

function battements(): number {
  const { palier, mouvement } = qualite().etat();
  if (mouvement === 'reduit') return 0;
  return palier === 'bas' ? 3 : palier === 'moyen' ? 5 : 7;
}

/** Vrai si les volets doivent se poser d'emblée, sans battre. */
export function voletsFixes(): boolean {
  return battements() === 0;
}

/**
 * Fait tourner une case jusqu'à `cible`, en partant de ce qu'elle affiche.
 *
 * `delai` est relatif à maintenant. Une case déjà en route est reprise : la
 * nouvelle cible remplace l'ancienne.
 */
export function rouler(el: HTMLElement, cible: string, delai = 0, fin?: () => void): void {
  // Déjà en route vers ce caractère, ou déjà posé dessus : on ne relance pas.
  // Taper le code de table ne fait tourner que la case qui change.
  if (el.dataset.cible === cible) {
    fin?.();
    return;
  }
  el.dataset.cible = cible;
  for (const t of taches) if (t.case === el) taches.delete(t);
  const n = battements();
  if (n === 0 || typeof requestAnimationFrame !== 'function') {
    fixer(el, cible);
    fin?.();
    return;
  }
  // Une case qui reste blanche ne tourne pas : rien à raconter, et autant
  // d'images épargnées à la rafale du tableau.
  if ((el.dataset.ch ?? ' ') === cible && (delai === 0 || cible === ' ')) {
    fin?.();
    return;
  }
  const suite: string[] = [];
  let i = ALPHA.indexOf(el.dataset.ch ?? ' ');
  if (i < 0) i = 0;
  // Un caractère hors de l'alphabet (une forme, un chiffre exotique) passe
  // quand même par quelques lettres avant de se poser.
  for (let s = 0; s < n; s += 1) {
    i = (i + 1 + ((s * 7 + cible.charCodeAt(0)) % 3)) % ALPHA.length;
    suite.push(ALPHA[i] ?? ' ');
  }
  suite.push(cible);
  taches.add({ case: el, suite, depart: performance.now() + delai, rang: 0, fin });
  boucle ??= requestAnimationFrame(tourner);
}

/** Une case de volet, rendue une fois ; c'est `rouler` qui l'anime. */
export function caseVolet(): JSX.Element {
  return (
    <>
      <span className="vl-h">
        <i> </i>
      </span>
      <span className="vl-b">
        <i> </i>
      </span>
      <span className="vl-v1">
        <i> </i>
      </span>
      <span className="vl-v2">
        <i> </i>
      </span>
    </>
  );
}

export interface PalettesProps {
  texte: string;
  /** Classe de taille : `vl-titre`, `vl-ligne`, `vl-sous`… */
  className?: string;
  /** Attente avant la première case, en millisecondes. */
  delai?: number;
  /** Décalage entre deux cases. */
  pas?: number;
  /** Nombre de cases ; par défaut, la longueur du texte. */
  largeur?: number;
  /** Case dont le joint s'allume (saisie du code de table). */
  curseur?: number | null;
  /** Libellé lu par le lecteur d'écran ; par défaut, le texte. */
  label?: string;
  style?: CSSProperties;
}

/**
 * Une rangée de volets.
 *
 * Elle part toujours de ce qu'elle affiche : quand le texte change (le code
 * de table qu'on tape), seules les cases touchées tournent.
 */
export const Palettes = memo(function Palettes({
  texte,
  className = '',
  delai = 0,
  pas = 40,
  largeur,
  curseur = null,
  label,
  style,
}: PalettesProps): JSX.Element {
  const n = largeur ?? [...texte].length;
  const ref = useRef<HTMLSpanElement>(null);
  const premier = useRef(true);

  useEffect(() => {
    const el = ref.current;
    if (el === null) return;
    const cases = Array.from(el.children) as HTMLElement[];
    const lettres = [...texte.toUpperCase()];
    const attente = premier.current ? delai : 0;
    premier.current = false;
    // Pendant la rafale, les demi-volets mobiles gardent leur calque : sans
    // ça, chaque battement fait recalculer l'arbre des calques de tout le
    // tableau (« Layerize », la moitié du coût mesuré).
    let restants = cases.length;
    el.classList.add('volets--roule');
    const fini = () => {
      restants -= 1;
      if (restants === 0) el.classList.remove('volets--roule');
    };
    cases.forEach((c, i) => {
      const cible = lettres[i] ?? ' ';
      rouler(c, cible, attente + i * pas, fini);
    });
  }, [texte, delai, pas, n]);

  return (
    <span
      ref={ref}
      className={`volets ${className}`}
      role="img"
      aria-label={label ?? texte}
      style={style}
    >
      {Array.from({ length: n }, (_, i) => (
        <span key={i} className={`vl${curseur === i ? ' vl--curseur' : ''}`} data-ch=" " aria-hidden="true">
          {caseVolet()}
        </span>
      ))}
    </span>
  );
});
