/**
 * Jetons partagés du client : la table des couleurs, les ressorts, les temps de
 * lecture, et les libellés du salon.
 *
 * Un seul fichier pour des constantes qui doivent rester d'accord entre elles.
 * Les ressorts disent *comment* une chose bouge ; `HOLD` dit combien de temps
 * l'étape reste à l'écran avant que la suivante ne s'applique. Une proposition
 * animée sur 600 ms mais tenue 200 ms serait coupée en plein vol : les deux
 * valeurs se relisent donc côte à côte.
 *
 * Les pauses ne sont pas de la décoration. Un code cassé, des essais épuisés,
 * une manche qui bascule sont des informations ; une information qu'on n'a pas
 * eu le temps de lire passe pour un bug.
 */

import {
  COULEURS_VALUES,
  type GameEvent,
  type GameMode,
  type RoomOptions,
} from '@mastommind/engine';
import type { Transition } from 'motion/react';

/* ------------------------------------------------------------------ */
/* La table des couleurs                                               */
/* ------------------------------------------------------------------ */

/**
 * Formes disponibles, une par index de couleur.
 *
 * Ce n'est pas une décoration : un Mastermind qui ne se joue qu'à la teinte est
 * injouable pour un daltonien (R5 laisse le nommage et le motif au client,
 * c'est donc ici que l'accessibilité se gagne ou se perd). La forme est
 * redondante avec la couleur, et le nom est redondant avec les deux.
 */
export type ShapeId =
  | 'circle'
  | 'square'
  | 'diamond'
  | 'triangle'
  | 'star'
  | 'hexagon'
  | 'drop'
  | 'cross';

export interface Colour {
  /** Index tel que le moteur le manipule : `0..couleurs-1` (R4). */
  index: number;
  /** Nom français, affiché sous le pion et lu par les lecteurs d'écran. */
  name: string;
  /** Forme du pion, seconde clé de lecture. */
  shape: ShapeId;
  /** Nom de la forme, énoncé quand la teinte ne suffit pas. */
  shapeName: string;
  /** Teinte pleine, en pleine lumière. */
  hue: string;
  /** Même teinte assombrie : socle du pion, bas du dégradé. */
  shade: string;
  /** Halo néon diffus, pour les surbrillances sans contour. */
  glow: string;
  /** Encre lisible posée *sur* la teinte. */
  ink: string;
  /** Touche du clavier qui pose cette couleur : `1` à `8`. */
  key: string;
}

/**
 * Les huit couleurs, dans l'ordre des index du moteur : les têtes de pions en
 * bakélite du jeu de voyage (Train de nuit).
 *
 * L'ordre compte : une table par défaut n'en utilise que six (R15), donc les
 * six premières doivent déjà couvrir toute la roue. Les deux dernières — un
 * rose et un ivoire — ne ressemblent à aucune des six, et leurs formes
 * (goutte, croix) sont les plus tranchées. `ink` est la couleur de l'emblème
 * en relief sur la tête du pion : claire sur les teintes sombres, foncée sur
 * le jaune, l'orange, le rose et l'ivoire.
 */
export const COLOURS: readonly Colour[] = [
  {
    index: 0,
    name: 'Rouge',
    shape: 'circle',
    shapeName: 'cercle',
    hue: '#c8322b',
    shade: '#7e1a15',
    glow: 'rgb(200 50 43 / 0.5)',
    ink: '#f6efe0',
    key: '1',
  },
  {
    index: 1,
    name: 'Bleu',
    shape: 'diamond',
    shapeName: 'losange',
    hue: '#2f63b5',
    shade: '#173a72',
    glow: 'rgb(47 99 181 / 0.5)',
    ink: '#f6efe0',
    key: '2',
  },
  {
    index: 2,
    name: 'Jaune',
    shape: 'triangle',
    shapeName: 'triangle',
    hue: '#e7b42c',
    shade: '#97700f',
    glow: 'rgb(231 180 44 / 0.5)',
    ink: '#3a2a08',
    key: '3',
  },
  {
    index: 3,
    name: 'Vert',
    shape: 'square',
    shapeName: 'carré',
    hue: '#2f8a4c',
    shade: '#17532b',
    glow: 'rgb(47 138 76 / 0.5)',
    ink: '#f6efe0',
    key: '4',
  },
  {
    index: 4,
    name: 'Orange',
    shape: 'star',
    shapeName: 'étoile',
    hue: '#e2731f',
    shade: '#93430b',
    glow: 'rgb(226 115 31 / 0.5)',
    ink: '#3a1b05',
    key: '5',
  },
  {
    index: 5,
    name: 'Violet',
    shape: 'hexagon',
    shapeName: 'hexagone',
    hue: '#7a52b0',
    shade: '#46296f',
    glow: 'rgb(122 82 176 / 0.5)',
    ink: '#f6efe0',
    key: '6',
  },
  {
    index: 6,
    name: 'Rose',
    shape: 'drop',
    shapeName: 'goutte',
    hue: '#df7aa0',
    shade: '#9a3d61',
    glow: 'rgb(223 122 160 / 0.5)',
    ink: '#3b0f22',
    key: '7',
  },
  {
    index: 7,
    name: 'Ivoire',
    shape: 'cross',
    shapeName: 'croix',
    hue: '#ece3cc',
    shade: '#a99c7c',
    glow: 'rgb(236 227 204 / 0.5)',
    ink: '#2b241a',
    key: '8',
  },
];

/** Nombre de couleurs que le client sait dessiner ; borne haute du domaine (R15). */
export const MAX_COLOURS = COLOURS.length;

/**
 * Couleur d'un index.
 *
 * Hors bornes, on rend la première plutôt que de casser le rendu : un index
 * aberrant est un bug de protocole, et un écran blanc n'aiderait personne à le
 * diagnostiquer.
 */
export function colourOf(index: number): Colour {
  const colour = COLOURS[index];
  if (colour === undefined) {
    const fallback = COLOURS[0];
    if (fallback === undefined) throw new RangeError('Table des couleurs vide');
    return fallback;
  }
  return colour;
}

/**
 * Libellé accessible d'une case.
 *
 * Teinte **et** forme : c'est la phrase que lit un lecteur d'écran, et c'est
 * elle qui rend une grille de Mastermind compréhensible sans voir les couleurs.
 */
export function colourLabel(index: number | null, masked = false): string {
  if (masked) return 'Couleur cachée';
  if (index === null) return 'Emplacement vide';
  const colour = colourOf(index);
  return `${colour.name}, ${colour.shapeName}`;
}

/* ------------------------------------------------------------------ */
/* Mouvement                                                           */
/* ------------------------------------------------------------------ */

export const SPRING = {
  /** Un pion qui se pose dans son logement. Raide : il claque, il ne flotte pas. */
  chip: { type: 'spring', stiffness: 640, damping: 26, mass: 0.6 },
  /** Une ligne de proposition qui arrive dans l'historique. */
  row: { type: 'spring', stiffness: 380, damping: 30 },
  /** Les pastilles d'indice qui s'allument après le verdict. */
  mark: { type: 'spring', stiffness: 520, damping: 22 },
  /** Entrée d'un panneau qui prend l'attention. */
  panel: { type: 'spring', stiffness: 260, damping: 26 },
  /** Apparition d'un badge, d'une pastille, d'un compteur. */
  badge: { type: 'spring', stiffness: 460, damping: 20 },
  /** Bascule d'un sélecteur segmenté. */
  toggle: { type: 'spring', stiffness: 700, damping: 34 },
} satisfies Record<string, Transition>;

/**
 * Écart entre deux pions d'une même proposition qui se posent, en ms.
 *
 * Un code fait de trois à six pions : à ce rythme, la ligne entière se pose en
 * moins d'un demi-battement, et l'œil suit le sens de lecture.
 */
export const PEG_MS = 70;

/**
 * Temps de lecture de chaque évènement du moteur, en millisecondes.
 *
 * La table est exhaustive par construction : ajouter un évènement au moteur
 * cesse de compiler tant qu'on ne lui a pas donné son temps de pose.
 */
export const HOLD: Record<GameEvent['type'], number> = {
  /** Un code scellé : bref, mais l'adversaire doit voir que ça a bougé. */
  'code-submitted': 520,
  /** Ouverture de manche : on annonce qui compose et pour combien d'essais. */
  'round-started': 900,
  /** Une proposition et son verdict. Le cœur du jeu : on ne l'expédie pas. */
  'guess-made': 620,
  /** Le code tombe. L'évènement le plus fort du jeu. */
  'code-cracked': 1100,
  /** Plus d'essais : la déception mérite qu'on s'arrête dessus. */
  'attempts-exhausted': 900,
  /** Fin de manche : les codes se révèlent, il faut le temps de les lire. */
  'round-over': 1400,
  /** Fin de match : on tient l'écran avant le tableau final. */
  'match-over': 1600,
};

/** Durée de vie d'un message éphémère, en millisecondes. */
export const NOTICE_MS = 3600;
/** Durée de vie d'une bannière d'annonce. */
export const ANNOUNCEMENT_MS = 2400;

/**
 * Tempo appliqué quand le système demande moins de mouvement.
 *
 * On ne supprime pas les étapes — l'ordre des évènements deviendrait
 * incompréhensible — on les raccourcit fortement.
 */
export const REDUCED_TEMPO = 0.25;

/** Vrai si le système demande de limiter les animations. */
export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/* ------------------------------------------------------------------ */
/* Les six réglages du salon                                           */
/* ------------------------------------------------------------------ */

export interface OptionCopy {
  /** Intitulé du réglage, au mot près celui de la table des règles (R15). */
  label: string;
  /** Une phrase qui dit ce que ce réglage change réellement dans la partie. */
  hint: string;
}

/**
 * Libellé et effet de chacun des six réglages (R15).
 *
 * Un intitulé énigmatique à régler au hasard est un piège : l'invité doit
 * pouvoir lire à quoi il joue avant que la partie ne commence, et l'hôte doit
 * mesurer ce qu'il change.
 */
export const OPTION_COPY: Record<keyof RoomOptions, OptionCopy> = {
  mode: {
    label: 'Mode de jeu',
    hint: 'Qui cherche, et quand. C’est le réglage qui change le plus la sensation de la partie.',
  },
  manches: {
    label: 'Match en',
    hint: 'Le match s’arrête dès qu’un joueur tient la majorité des manches. Une manche nulle se rejoue et ne compte pas.',
  },
  colonnes: {
    label: 'Longueur du code',
    hint: 'Le nombre de pions à retrouver, dans le bon ordre.',
  },
  couleurs: {
    label: 'Nombre de couleurs',
    hint: 'La réserve dans laquelle chaque pion est pioché.',
  },
  essais: {
    label: 'Essais par code',
    hint: 'Les propositions accordées à chaque décodeur. À court d’essais, on n’a plus rien à jouer de la manche.',
  },
  doublons: {
    label: 'Couleurs répétables',
    hint: 'Autorise un code qui répète une couleur — jusqu’au code entièrement monochrome.',
  },
};

export interface OptionChoice<V> {
  value: V;
  /** Libellé du bouton. Court : il tient dans une pastille. */
  label: string;
  /** Ce que ce choix change, en quelques mots. `null` quand le libellé suffit. */
  note: string | null;
}

/**
 * Les deux modes, expliqués.
 *
 * C'est le seul réglage dont le libellé ne suffit pas : « simultané » et
 * « alterné » ne disent pas comment on gagne, et les deux modes ne se gagnent
 * pas de la même façon (R65 à R76 contre R77 à R89).
 */
export const MODE_CHOICES: readonly OptionChoice<GameMode>[] = [
  {
    value: 'simultane',
    label: 'Duel simultané',
    note: 'Les deux composent, puis les deux cherchent en même temps : le premier qui casse le code prend la manche. Personne n’attend jamais.',
  },
  {
    value: 'alterne',
    label: 'Chacun son tour',
    note: 'A compose, B cherche ; puis on échange. La manche revient à celui qui a trouvé en le moins d’essais. C’est le Mastermind historique.',
  },
];

export const MANCHES_CHOICES: readonly OptionChoice<number>[] = [
  { value: 1, label: '1', note: 'Manche sèche' },
  { value: 3, label: '3', note: '2 manches à gagner' },
  { value: 5, label: '5', note: '3 manches à gagner' },
  { value: 7, label: '7', note: '4 manches à gagner' },
];

export const COLONNES_CHOICES: readonly OptionChoice<number>[] = [
  { value: 3, label: '3', note: 'Découverte' },
  { value: 4, label: '4', note: 'Le classique' },
  { value: 5, label: '5', note: 'Corsé' },
  { value: 6, label: '6', note: 'Redoutable' },
];

export const COULEURS_CHOICES: readonly OptionChoice<number>[] = COULEURS_VALUES.map((value) => ({
  value,
  label: String(value),
  note: null,
}));

export const ESSAIS_CHOICES: readonly OptionChoice<number>[] = [
  { value: 8, label: '8', note: 'Tendu' },
  { value: 10, label: '10', note: 'Équilibré' },
  { value: 12, label: '12', note: 'Confortable' },
  { value: 15, label: '15', note: 'Large' },
];

/**
 * Nombre de codes possibles, formaté pour l'affichage du salon.
 *
 * Le vrai décompte vit dans le moteur (`countCodes`) ; ici on ne fait que le
 * rendre lisible. C'est la seule mesure honnête de la difficulté choisie : deux
 * réglages différents peuvent donner la même, et l'hôte doit le voir.
 */
export function formatCount(total: number): string {
  return total.toLocaleString('fr-FR');
}

/**
 * Raison pour laquelle un choix est indisponible, `null` s'il l'est.
 *
 * Sans doublon, il faut au moins autant de couleurs que de colonnes, sinon
 * aucun code n'existe (R18). Le serveur corrigerait tout seul (R19) — mais en
 * silence, et l'hôte verrait son réglage changer sans comprendre. On grise donc
 * les choix impossibles et on écrit pourquoi.
 */
export function choiceBlockedBy(
  id: keyof RoomOptions,
  value: number,
  options: RoomOptions,
): string | null {
  if (id === 'couleurs' && !options.doublons && value < options.colonnes) {
    return `Sans doublon, un code de ${String(options.colonnes)} pions tous différents n’existe pas avec seulement ${String(value)} couleurs.`;
  }
  return null;
}

/** Résultat d'un changement de réglage : la configuration, et ce qu'on a dû corriger. */
export interface OptionUpdate {
  options: RoomOptions;
  /** Phrase à dire au joueur quand la cohérence a imposé une seconde correction. */
  correction: string | null;
}

/**
 * Applique un changement de réglage en rétablissant nous-mêmes la cohérence R18.
 *
 * On reproduit exactement l'arbitrage du moteur — on relève les couleurs, on ne
 * raccourcit jamais le code (R19, D6) — pour que le serveur n'ait plus rien à
 * corriger derrière, et on rend la phrase qui explique la correction. Subir un
 * réglage qui change tout seul est le meilleur moyen de croire à un bug.
 */
export function applyOption(options: RoomOptions, patch: Partial<RoomOptions>): OptionUpdate {
  const next: RoomOptions = { ...options, ...patch };
  if (next.doublons || next.couleurs >= next.colonnes) {
    return { options: next, correction: null };
  }
  const raised = COULEURS_VALUES.find((value) => value >= next.colonnes) ?? next.colonnes;
  return {
    options: { ...next, couleurs: raised },
    correction: `Sans doublon, il faut au moins ${String(next.colonnes)} couleurs : la réserve passe à ${String(raised)}.`,
  };
}
