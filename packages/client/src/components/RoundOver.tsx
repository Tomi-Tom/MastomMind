/**
 * Fin de manche, et fin de match : ce qu'on cherchait, et pourquoi c'est fini.
 *
 * C'est le seul moment où les deux codes sont publics (R101) : jusque-là, celui
 * qu'on cherchait n'a jamais quitté le serveur (R98). On les montre donc en
 * grand, côte à côte, avec ce que chacun en a fait — trouvé en tant d'essais,
 * ou pas trouvé du tout.
 *
 * L'enchaînement est explicite : la manche suivante ne part que lorsque les
 * **deux** l'ont demandée (R97, D16). Un compte à rebours automatique
 * emporterait le code révélé avant qu'on ait pu le lire.
 *
 * Une manche nulle ne consomme rien et se rejoue (R94, D9) : le dire ici évite
 * de croire que le score s'est perdu.
 */

import { motion } from 'motion/react';

import { opponentOf, type GameView, type RoomView } from '@mastommind/engine';

import { colourLabel, PEG_MS, SPRING } from '../anim/tokens.js';
import { leaveTable, ready, rematch } from '../lib/actions.js';
import { matchReason, roundReason, seatAccent } from '../lib/duel.js';
import { nameAtSeat, selectMe } from '../lib/store.js';
import { ColourChip } from './ColourChip.js';

export interface RoundOverProps {
  room: RoomView;
  game: GameView;
  /** Vrai tant que l'écran n'a pas rattrapé le serveur : on neutralise les boutons. */
  syncing: boolean;
  playerId: string | null;
}

export function RoundOver({ room, game, syncing, playerId }: RoundOverProps) {
  const over = game.phase === 'match-over';
  const me = selectMe({ room, playerId });
  const isHost = me?.isHost ?? false;
  const winner = over ? game.winner : game.roundWinner;
  const accent = winner === null ? 'var(--ink-mid)' : seatAccent(winner);
  const mine = winner !== null && winner === game.seat;

  const title = over
    ? winner === null
      ? 'Match nul'
      : mine
        ? 'Vous emportez le match'
        : `${nameAtSeat(room, winner)} emporte le match`
    : winner === null
      ? `Manche ${String(game.round)} nulle`
      : mine
        ? `Vous prenez la manche ${String(game.round)}`
        : `${nameAtSeat(room, winner)} prend la manche ${String(game.round)}`;

  return (
    <div className="fixed inset-0 z-90 grid place-items-center overflow-auto p-4 pb-20">
      <motion.div
        aria-hidden="true"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="absolute inset-0"
        style={{ background: 'rgb(4 6 14 / 0.72)', backdropFilter: 'blur(6px)' }}
      />

      <motion.section
        initial={{ y: 26, opacity: 0, scale: 0.97 }}
        animate={{ y: 0, opacity: 1, scale: 1 }}
        transition={SPRING.panel}
        className="mm-glass relative flex w-[min(42rem,100%)] flex-col gap-5 rounded-[26px] p-6"
        style={{ boxShadow: `var(--lift-3), inset 0 0 0 1.5px ${accent}` }}
        role="dialog"
        aria-modal="false"
        aria-label={title}
      >
        <header className="flex flex-col items-center gap-1.5 text-center">
          <span className="hud">{over ? 'Fin du match' : `Fin de la manche ${String(game.round)}`}</span>
          <h2 className="font-mono text-2xl font-bold" style={{ color: accent }}>
            {title}
          </h2>
          <p className="text-sm" style={{ color: 'var(--ink-mid)' }}>
            {over
              ? matchReason(game, winner === null ? '' : nameAtSeat(room, winner))
              : roundReason(game, winner === null ? '' : nameAtSeat(room, winner))}
          </p>
          {over && (
            <p className="tnum text-sm font-bold" style={{ color: 'var(--ink-mid)' }}>
              {game.scores.join(' — ')}
            </p>
          )}
        </header>

        <div className="grid gap-3 sm:grid-cols-2">
          {game.codes.map((code, seat) => (
            <CodeReveal
              key={seat}
              code={code}
              label={`Code de ${nameAtSeat(room, seat)}`}
              seat={seat}
              colonnes={game.options.colonnes}
              // Le code composé par `seat` est celui que son adversaire cherchait.
              hunter={nameAtSeat(room, opponentOf(seat))}
              attempts={game.crackedIn[opponentOf(seat)] ?? null}
            />
          ))}
        </div>

        {over ? (
          <div className="flex flex-wrap items-center justify-center gap-2">
            {isHost ? (
              <button
                type="button"
                onClick={() => void rematch()}
                disabled={room.status !== 'finished'}
                className="mm-neon flex-1 rounded-2xl px-5 py-3.5 text-base"
              >
                Revanche — retour au salon
              </button>
            ) : (
              <p className="flex-1 text-center text-sm" style={{ color: 'var(--ink-mid)' }}>
                L’hôte peut relancer une table depuis le salon.
              </p>
            )}
            <button
              type="button"
              onClick={() => void leaveTable()}
              className="mm-ghost px-4 py-3 text-sm"
            >
              Quitter la table
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={() => void ready()}
              disabled={!game.canReady || syncing}
              className={`mm-neon w-full rounded-2xl px-5 py-3.5 text-base ${
                game.canReady && !syncing ? 'anim-pulse' : ''
              }`}
            >
              {game.canReady ? 'Manche suivante' : 'En attente de votre adversaire…'}
            </button>
            <p className="hud">
              {game.ready.map((flag, seat) => `${nameAtSeat(room, seat)} ${flag ? '✓' : '…'}`).join('   ')}
            </p>
          </div>
        )}
      </motion.section>
    </div>
  );
}

/**
 * Un code, enfin lisible.
 *
 * `null` veut dire « encore scellé » : on dessine alors des logements muets,
 * jamais une couleur de repli. Un pion tiré au hasard pour boucher un trou
 * serait une fuite d'information inventée par l'écran.
 */
function CodeReveal({
  code,
  label,
  seat,
  colonnes,
  hunter,
  attempts,
}: {
  code: number[] | null;
  label: string;
  seat: number;
  colonnes: number;
  /** Celui qui cherchait ce code. */
  hunter: string;
  /** Essais qu'il lui a fallu, `null` s'il ne l'a pas trouvé. */
  attempts: number | null;
}) {
  const accent = seatAccent(seat);
  const columns = code ?? [];

  return (
    <div
      className="mm-inset flex flex-col items-center gap-2 p-3"
      style={{ boxShadow: `var(--carve), inset 0 0 0 1px ${accent}33` }}
    >
      <span className="hud truncate" style={{ color: accent }}>
        {label}
      </span>
      <div className="flex flex-wrap justify-center gap-1.5">
        {code === null
          ? Array.from({ length: colonnes }, (_, slot) => (
              <ColourChip key={slot} colour={null} masked size="md" />
            ))
          : columns.map((colour, column) => (
              <motion.span
                key={column}
                initial={{ rotateY: 90, opacity: 0 }}
                animate={{ rotateY: 0, opacity: 1 }}
                transition={{ ...SPRING.chip, delay: (column * PEG_MS) / 1000 }}
              >
                <ColourChip
                  colour={colour}
                  size="md"
                  label={`Colonne ${String(column + 1)}, ${colourLabel(colour)}`}
                />
              </motion.span>
            ))}
      </div>
      <span className="text-center text-[11px]" style={{ color: 'var(--ink-lo)' }}>
        {code === null
          ? // Manche interrompue avant la composition : il n'y a pas de code à
            // révéler, et prétendre que l'autre « ne l'a pas trouvé » serait faux.
            'Jamais composé — manche interrompue'
          : attempts === null
            ? `${hunter} ne l’a pas trouvé`
            : `${hunter} l’a trouvé en ${String(attempts)} essai${attempts > 1 ? 's' : ''}`}
      </span>
    </div>
  );
}
