/**
 * Le marquage d'une proposition. La pièce la plus délicate de l'écran.
 *
 * Les pastilles sont **groupées à part et triées** — bien placés d'abord, mal
 * placés ensuite, logements muets à la fin (R32, R34, D22) — et ne sont
 * **jamais** alignées sur les colonnes de la proposition (R33). Le moteur ne
 * rend que deux nombres (R30, H3) : un joueur qui croirait lire une position se
 * tromperait, et l'écran en serait la seule cause.
 *
 * Elles se distinguent sans la couleur, ce qui est non négociable dans un jeu
 * où l'on regarde déjà six teintes :
 *  - **bien placé** : pastille pleine, cerclée de lumière ;
 *  - **mal placé** : anneau creux, centre vide ;
 *  - **muet** : point minuscule et éteint.
 *
 * Le bloc est en outre séparé de la proposition par une rainure verticale : ce
 * qui est d'un côté est ordonné, ce qui est de l'autre ne l'est pas. Depuis
 * qu'il se lit en premier, le marquage est à gauche de la rainure et la
 * proposition à droite.
 */

import { motion } from 'motion/react';

import type { Mark } from '@mastommind/engine';

import { SPRING } from '../anim/tokens.js';
import { markCounts, markSentence, pegsOf, type PegKind } from '../lib/duel.js';
import { revelation, tempoAffichage } from '../lib/tempo.js';

export interface MarksProps {
  mark: Mark;
  /** Nombre de logements dessinés : la ligne fait toujours cette largeur. */
  colonnes: number;
  size?: 'sm' | 'md';
  /**
   * Rejoue la révélation : les pastilles s'allument aux instants du tempo
   * partagé (`revealSchedule(colonnes).marksAt`), après les pions de la ligne,
   * puis les chiffres à `countAt`. Piloté par `beat.id`, jamais par le rendu.
   */
  animate?: boolean;
}

/**
 * Diamètre d'une pastille selon sa nature, en pixels.
 *
 * `sm` était à 9 px et 5 px (audit, défaut #4) : la plus petite chose de
 * l'écran portait l'information la plus importante. 18 px reste sous les 44
 * px des cibles tactiles — ce ne sont pas des cibles — mais au-dessus du
 * texte de corps le plus petit de la feuille de style (11px `.hud`).
 */
const PEG_PX: Record<'sm' | 'md', { peg: number; mute: number }> = {
  sm: { peg: 18, mute: 10 },
  md: { peg: 22, mute: 12 },
};

function pegStyle(kind: PegKind, size: 'sm' | 'md') {
  const { peg, mute } = PEG_PX[size];
  if (kind === 'exact') {
    return {
      width: peg,
      height: peg,
      background: 'radial-gradient(circle at 32% 28%, #ffffff, var(--good) 62%)',
      boxShadow: '0 0 8px -1px var(--good), inset 0 0 0 1px rgb(255 255 255 / 0.6)',
    };
  }
  if (kind === 'colour') {
    return {
      width: peg,
      height: peg,
      // Creuse : c'est le vide au centre qui la distingue, pas sa teinte.
      background: 'rgb(8 10 13 / 0.85)',
      boxShadow: 'inset 0 0 0 2px var(--warn), 0 0 7px -2px var(--warn)',
    };
  }
  return {
    width: mute,
    height: mute,
    background: 'rgb(207 214 221 / 0.16)',
    boxShadow: 'inset 0 0 0 1px rgb(207 214 221 / 0.12)',
  };
}

export function Marks({ mark, colonnes, size = 'sm', animate = false }: MarksProps) {
  const r = revelation(colonnes, tempoAffichage());
  const pegs = pegsOf(mark, colonnes);
  const sentence = markSentence(mark, colonnes);
  const counts = markCounts(mark, colonnes);
  // Deux rangées, remplies de haut en bas puis de gauche à droite : la largeur
  // du bloc ne dépend que des colonnes, jamais du marquage. Une ligne à un seul
  // indice occupe donc la même place qu'une ligne pleine, et la grille ne
  // tremble pas d'une proposition à l'autre.
  const columns = Math.ceil(Math.max(1, colonnes) / 2);
  const width = columns * (PEG_PX[size].peg + 4);

  return (
    <span className="flex items-center gap-1.5" role="img" aria-label={sentence} title={sentence}>
      <span
        className="grid grid-flow-col grid-rows-2 place-items-center gap-1"
        style={{ width }}
        aria-hidden="true"
      >
        {pegs.map((kind, index) => (
          <motion.span
            key={index}
            className="block rounded-full"
            style={pegStyle(kind, size)}
            initial={animate ? { scale: 0, opacity: 0 } : false}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ ...SPRING.mark, delay: animate ? (r.marksAt[index] ?? 0) / 1000 : 0 }}
          />
        ))}
      </span>
      {/* Les chiffres viennent après la dernière pastille, à `countAt` : lus
          avant, ils gâchaient la révélation (audit P2-6). */}
      <motion.span
        className="tnum flex items-baseline gap-1 text-xs font-bold"
        aria-hidden="true"
        initial={animate ? { opacity: 0, scale: 0.8 } : false}
        animate={{ opacity: 1, scale: 1 }}
        transition={{
          duration: r.countPopMs / 1000,
          ease: [0.3, 1.4, 0.5, 1],
          delay: animate ? r.countAt / 1000 : 0,
        }}
      >
        <span style={{ color: 'var(--good)' }}>{counts.exact}</span>
        <span style={{ color: 'var(--ink-lo)' }}>·</span>
        <span style={{ color: 'var(--warn)' }}>{counts.colour}</span>
      </motion.span>
    </span>
  );
}
