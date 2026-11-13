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
 *
 * La fin de **match** passe par `<EcranFin>` du cadre commun : verdict,
 * chiffre, trois lignes, puis REJOUER · ARCADE · PARTAGER dans cet ordre, le
 * même dans les onze jeux. Le bilan des deux codes, lui, est du contenu propre
 * à MastomMind : il vit dans les enfants libres du gabarit, exactement où le
 * paquet le prévoit. La fin de **manche** n'est pas une fin de partie et ne
 * change pas.
 */

import { EcranFin } from '@tombp/arcade';
import { motion } from 'motion/react';

import { opponentOf, PACE, type GameView, type RoomView } from '@mastommind/engine';

import { colourLabel, SPRING } from '../anim/tokens.js';
import { leaveTable, ready, rematch } from '../lib/actions.js';
import { matchReason, roundReason, seatAccent } from '../lib/duel.js';
import { nameAtSeat, selectMe, useStore } from '../lib/store.js';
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
  const claimed = useStore((state) => state.claimed);
  const claimedBy = claimed !== null && claimed.round === game.round ? claimed.seat : null;
  const me = selectMe({ room, playerId });
  const isHost = me?.isHost ?? false;
  const winner = over ? game.winner : game.roundWinner;
  const accent = winner === null ? 'var(--ink-mid)' : seatAccent(winner);
  const mine = winner !== null && winner === game.seat;

  if (over) return <FinDeMatch room={room} game={game} isHost={isHost} mine={mine} />;

  const title =
    winner === null
      ? `Manche ${String(game.round)} nulle`
      : mine
        ? `Vous ${claimedBy === winner ? 'réclamez' : 'prenez'} la manche ${String(game.round)}`
        : `${nameAtSeat(room, winner)} ${claimedBy === winner ? 'réclame' : 'prend'} la manche ${String(game.round)}`;

  return (
    <div className="fixed inset-0 z-90 grid place-items-center overflow-auto p-4 pb-20">
      <motion.div
        aria-hidden="true"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="absolute inset-0"
        style={{ background: 'rgb(12 14 18 / 0.72)', backdropFilter: 'blur(6px)' }}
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
          <span className="hud">{`Fin de la manche ${String(game.round)}`}</span>
          <h2 className="font-mono text-2xl font-bold" style={{ color: accent }}>
            {title}
          </h2>
          <p className="text-sm" style={{ color: 'var(--ink-mid)' }}>
            {roundReason(game, winner === null ? '' : nameAtSeat(room, winner), claimedBy)}
          </p>
        </header>

        <BilanDesCodes room={room} game={game} />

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
      </motion.section>
    </div>
  );
}

/**
 * La fin de match, sur le gabarit commun.
 *
 * Le verdict, le score et trois lignes viennent du paquet ; dessous, le bilan
 * des deux codes reste ce qu'il était — c'est le seul moment où ils sont
 * publics (R101), et l'audit le protège. Puis REJOUER · ARCADE · PARTAGER,
 * toujours dans cet ordre, la porte d'entrée du jeu suivant.
 *
 * Trois écarts forcés par l'API réelle du paquet, notés ici plutôt que subis :
 * `<EcranFin>` n'a ni bouton désactivable ni ligne d'explication. « Rejouer »
 * disparaît donc pour qui ne peut pas relancer — l'invité, ou l'hôte tant que
 * le serveur n'a pas clos la table — et la phrase qui le dit descend dans le
 * contenu libre, au-dessus des codes.
 */
function FinDeMatch({
  room,
  game,
  isHost,
  mine,
}: {
  room: RoomView;
  game: GameView;
  isHost: boolean;
  mine: boolean;
}) {
  const winner = game.winner;
  const peutRelancer = isHost && room.status === 'finished';

  const verdict = winner === null ? 'MATCH NUL' : mine ? 'GAGNÉ' : 'PERDU';
  const mode = game.options.mode === 'simultane' ? 'Duel simultané' : 'Duel alterné';
  const manches = `${String(game.target)} manche${game.target > 1 ? 's' : ''} gagnante${
    game.target > 1 ? 's' : ''
  }`;

  return (
    <div className="fixed inset-0 z-90 overflow-auto" style={{ background: 'var(--color-acier-950)' }}>
      <EcranFin
        id="TBP-004"
        verdict={verdict}
        chiffre={game.scores.join(' — ')}
        lignes={[
          matchReason(game, winner === null ? '' : nameAtSeat(room, winner)),
          `${mode}, ${manches}`,
          `Code de ${String(game.options.colonnes)} colonnes, ${String(game.options.couleurs)} couleurs, ${String(game.options.essais)} essais`,
        ]}
        surRejouer={peutRelancer ? () => void rematch() : undefined}
        actions={[{ libelle: 'QUITTER LA TABLE', surClic: () => void leaveTable() }]}
      >
        {!peutRelancer && (
          <p className="mb-4 text-center text-sm" style={{ color: 'var(--ink-mid)' }}>
            L’hôte peut relancer une table depuis le salon.
          </p>
        )}
        <BilanDesCodes room={room} game={game} />
      </EcranFin>
    </div>
  );
}

/**
 * Les deux codes, côte à côte, et ce que chacun en a fait.
 *
 * Il sert la fin de manche et la fin de match : c'est le même bilan, et le
 * dupliquer serait le meilleur moyen d'en corriger un seul.
 */
function BilanDesCodes({ room, game }: { room: RoomView; game: GameView }) {
  return (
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
                transition={{ ...SPRING.chip, delay: (column * PACE.pegStepMs) / 1000 }}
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
