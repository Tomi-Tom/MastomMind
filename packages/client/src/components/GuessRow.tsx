/**
 * Une ligne d'historique : le rang, le verdict, la proposition.
 *
 * Cet ordre-là, et pas l'inverse. On relit une colonne d'essais pour une seule
 * raison — chercher les lignes qui ont marqué — et le verdict vivait tout à
 * droite, après quatre à six pions, donc au bout d'un balayage horizontal par
 * ligne. Posé juste après le rang, il se lit en une seule descente de l'œil, et
 * la proposition vient répondre à la question qu'il pose.
 *
 * La ligne se pose **pion par pion** dans le sens de la lecture, et le marquage
 * ne s'allume qu'ensuite (tempo partagé du moteur, voir `lib/tempo.ts`).
 * C'est tout le suspense du jeu : on voit ce qu'on a joué avant d'apprendre ce
 * que ça vaut. La file d'affichage tient ce battement assez longtemps pour que
 * le verdict ne double jamais la proposition (voir `queue.ts`).
 *
 * Le rang est affiché à partir de `1` alors que le moteur indexe à partir de
 * `0` (R12) : personne ne compte ses essais en commençant par zéro.
 *
 * La rainure change de sens mais pas de rôle : elle sépare toujours ce qui est
 * ordonné — la proposition, colonne par colonne — de ce qui ne l'est pas — le
 * marquage, deux nombres et rien d'autre (R33).
 */

import { motion } from 'motion/react';

import type { Attempt } from '@mastommind/engine';

import { colourLabel, SPRING } from '../anim/tokens.js';
import { revelation, tempoAffichage } from '../lib/tempo.js';
import { ColourChip } from './ColourChip.js';
import { Marks } from './Marks.js';

export interface GuessRowProps {
  attempt: Attempt;
  /** Rang de la proposition, à partir de `0` (R12). On affiche `index + 1`. */
  index: number;
  colonnes: number;
  /** La ligne qui vient d'arriver : elle se pose et s'allume. */
  latest?: boolean;
  /** Accent du décodeur à qui appartient la ligne. */
  accent?: string;
  /** Ligne gagnante : le code est tombé sur celle-ci. */
  cracked?: boolean;
}

export function GuessRow({
  attempt,
  index,
  colonnes,
  latest = false,
  accent = 'var(--neon)',
  cracked = false,
}: GuessRowProps) {
  // Le tempo partagé du moteur : pions, puis pastilles, puis chiffres. Sans
  // lui, un code de six colonnes verrait ses pastilles s'allumer sur des pions
  // encore en vol.
  const r = revelation(colonnes, tempoAffichage());
  const verdictDelay = latest ? (r.marksAt[0] ?? 0) : 0;

  return (
    <motion.li
      className="relative flex items-center gap-2 rounded-lg px-1.5 py-0.5"
      initial={latest ? { opacity: 0, x: -14 } : false}
      animate={{ opacity: 1, x: 0 }}
      transition={SPRING.row}
      style={{
        background: cracked ? 'rgb(62 240 154 / 0.10)' : undefined,
        boxShadow: cracked ? 'inset 0 0 0 1px rgb(62 240 154 / 0.45)' : undefined,
      }}
    >
      {/* Le halo de la ligne fraîche : il s'éteint tout seul, il ne marque rien
          de durable — c'est le rang qui identifie une ligne, pas sa lumière. */}
      {latest && (
        <motion.span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-lg"
          style={{ boxShadow: `inset 0 0 0 1.5px ${accent}`, background: `${accent}14` }}
          initial={{ opacity: 1 }}
          animate={{ opacity: 0 }}
          transition={{ duration: 1.1, delay: verdictDelay / 1000 }}
        />
      )}

      <span className="tnum w-5 shrink-0 text-right text-[11px] font-bold" style={{ color: 'var(--ink-lo)' }}>
        {index + 1}
      </span>

      <Marks mark={attempt.mark} colonnes={colonnes} animate={latest} />

      {/* Rainure : à droite l'ordre compte, à gauche il ne veut rien dire. */}
      <span
        aria-hidden="true"
        className="mx-1 h-5 w-px shrink-0"
        style={{ background: 'var(--line-soft)' }}
      />

      <span className="flex gap-1">
        {attempt.guess.map((colour, column) => (
          <motion.span
            key={column}
            className="flex"
            initial={latest ? { scale: 0.3, opacity: 0, y: -8 } : false}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            transition={{ ...SPRING.chip, delay: latest ? (r.pegsAt[column] ?? 0) / 1000 : 0 }}
          >
            <ColourChip
              colour={colour}
              size="sm"
              label={`Colonne ${String(column + 1)}, ${colourLabel(colour)}`}
            />
          </motion.span>
        ))}
      </span>
    </motion.li>
  );
}
