/**
 * Le tableau de bord du match : où l'on en est, et ce qu'il reste à gagner.
 *
 * Trois informations, et pas une de plus : le mode — les deux ne se gagnent pas
 * de la même façon —, la manche en cours, et les manches déjà prises. Le seuil
 * est écrit en toutes lettres (R91) parce qu'un « 2 — 1 » ne dit pas à lui seul
 * si le match est sur le point de finir.
 *
 * Les manches gagnées sont aussi dessinées en jetons : autant de logements que
 * de manches nécessaires, remplis au fur et à mesure. On voit d'un coup d'œil
 * la distance au but, ce qu'un nombre seul ne montre pas.
 */

import { motion, useMotionValueEvent, useSpring } from 'motion/react';
import { useEffect, useState, type CSSProperties } from 'react';

import { ALL_SEATS, type GameView, type RoomView } from '@mastommind/engine';

import { prefersReducedMotion, SPRING } from '../anim/tokens.js';
import { seatAccent, seatWash } from '../lib/duel.js';
import { nameAtSeat } from '../lib/store.js';

export interface ScoreboardProps {
  room: RoomView;
  game: GameView;
}

export function Scoreboard({ room, game }: ScoreboardProps) {
  const alterne = game.options.mode === 'alterne';

  return (
    <div className="mm-glass flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-[20px] px-4 py-3">
      <div className="flex flex-col">
        <span className="hud mm-secondaire">{alterne ? 'Chacun son tour' : 'Duel simultané'}</span>
        <span className="flex items-baseline gap-2">
          <span className="font-mono text-lg font-bold">Manche {game.round}</span>
          <span className="hud">
            {alterne ? `temps ${String(game.leg + 1)} sur 2` : `en ${String(game.options.manches)}`}
          </span>
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2 sm:gap-4">
        {ALL_SEATS.map((seat) => (
          <SeatScore
            key={seat}
            seat={seat}
            name={nameAtSeat(room, seat)}
            score={game.scores[seat] ?? 0}
            target={game.target}
            mine={seat === game.seat}
            leader={game.winner === seat}
          />
        ))}
      </div>

      {/* Le seuil se lit une fois par match, pas à chaque proposition : sur un
          téléphone couché, c'est la ligne qui cède sa place à la grille. */}
      <span className="hud mm-secondaire w-full text-center sm:w-auto sm:text-right">
        {game.target} manche{game.target > 1 ? 's' : ''} pour emporter le match
      </span>
    </div>
  );
}

function SeatScore({
  seat,
  name,
  score,
  target,
  mine,
  leader,
}: {
  seat: number;
  name: string;
  score: number;
  target: number;
  mine: boolean;
  leader: boolean;
}) {
  const accent = seatAccent(seat);
  const pips = Array.from({ length: target }, (_, index) => index);

  return (
    <motion.div
      layout
      transition={SPRING.badge}
      className="flex items-center gap-2.5 rounded-2xl px-3 py-1.5"
      style={{
        background: `linear-gradient(100deg, ${seatWash(seat)} 0%, rgb(8 10 13 / 0.35) 70%)`,
        boxShadow: leader
          ? `inset 0 0 0 1.5px ${accent}, 0 0 22px -8px ${accent}`
          : mine
            ? `inset 0 0 0 1px ${accent}`
            : 'inset 0 0 0 1px var(--line-soft)',
      }}
    >
      <span className="flex min-w-0 flex-col">
        {/* Pas de troncature : « To… » au téléphone ne disait plus qui
            menait (audit P3-11). Le nom passe à la ligne s'il le faut. */}
        <span className="text-sm font-bold break-words" style={{ maxWidth: '12rem' }}>
          {name}
          {mine && <span style={{ color: 'var(--ink-lo)' }}> (vous)</span>}
        </span>
        <span className="flex gap-1" aria-hidden="true">
          {pips.map((pip) => (
            <motion.span
              key={pip}
              className="block h-1.5 w-4 rounded-full"
              animate={{
                backgroundColor: pip < score ? accent : 'rgb(207 214 221 / 0.14)',
                boxShadow: pip < score ? `0 0 8px -2px ${accent}` : `0 0 0 0 ${accent}`,
              }}
              transition={SPRING.badge}
            />
          ))}
        </span>
      </span>
      <Ticker
        value={score}
        className="text-2xl leading-none font-bold"
        style={{ color: accent }}
        label={`${name} : ${String(score)} manche${score > 1 ? 's' : ''} gagnée${score > 1 ? 's' : ''}`}
      />
    </motion.div>
  );
}

/**
 * Un nombre qui s'incrémente au lieu de sauter.
 *
 * Un score qui change sous les yeux se remarque ; un score qui a changé pendant
 * qu'on regardait ailleurs passe inaperçu. Quand le système demande moins de
 * mouvement, on écrit la valeur directement : l'information reste, le
 * mouvement disparaît.
 */
export function Ticker({
  value,
  className = '',
  style,
  label,
}: {
  value: number;
  className?: string;
  style?: CSSProperties;
  /** Libellé lu à voix haute, si le nombre seul ne se suffit pas. */
  label?: string;
}) {
  const reduced = prefersReducedMotion();
  const spring = useSpring(value, { stiffness: 210, damping: 26, mass: 0.7 });
  const [shown, setShown] = useState(value);

  useEffect(() => {
    if (reduced) setShown(value);
    else spring.set(value);
  }, [reduced, spring, value]);

  useMotionValueEvent(spring, 'change', (current) => setShown(Math.round(current)));

  return (
    <span className={`tnum ${className}`} style={style} aria-label={label} title={label}>
      {shown}
    </span>
  );
}
