/**
 * Fin de manche et fin de match au téléphone : le tableau des arrivées, debout.
 *
 * Même scène que sur grand écran — le tunnel, les phares, l'éclair, puis les
 * palettes — mais le tableau occupe l'écran et le bouton qui enchaîne est sous
 * le pouce. Sur un seul téléphone, c'est le gagnant qu'on nomme.
 */

import { EcranFin } from '@tombp/arcade';
import { useEffect, type CSSProperties, type JSX } from 'react';

import { opponentOf, type GameView, type RoomView } from '@mastommind/engine';

import { colourLabel } from '../anim/tokens.js';
import { Deadline } from '../components/Deadline.js';
import { matchReason, roundReason } from '../lib/duel.js';
import { useQualite } from '../lib/qualite/index.js';
import { deadlineForSeat, nameAtSeat, selectMe, useStore } from '../lib/store.js';
import { vibrer } from '../lib/telephone.js';
import { CodeEnPalettes, issueDe, Quai, titres } from '../train/Arrivees.js';
import { Fiche } from '../train/Fiche.js';
import { SCENE, useCadre } from '../train/geometrie.js';
import type { Commandes } from './commandes.js';
import { Enseigne } from './Enseigne.js';
import { nomDuMode } from './Reglages.js';

export interface ArriveesPocheProps {
  room: RoomView;
  game: GameView;
  syncing: boolean;
  playerId: string | null;
  joue: boolean;
  tableau: boolean;
  commandes: Commandes;
  local: boolean;
  onFermer: () => void;
}

export function ArriveesPoche(props: ArriveesPocheProps): JSX.Element {
  const { game, joue, tableau } = props;
  const { mouvement, palier } = useQualite();
  const { largeur, hauteur } = useCadre();
  const issue = issueDe(game);
  const anime = joue && mouvement === 'plein';
  const e = Math.max(largeur / SCENE.w, hauteur / SCENE.h);
  const scene: CSSProperties = {
    transform: `translate(${String((largeur - SCENE.w * e) / 2)}px, ${String(hauteur - SCENE.h * e)}px) scale(${String(e)})`,
  };

  // Le tableau redit ce que disent les annonces : elles se taisent derrière lui.
  useEffect(() => {
    document.documentElement.dataset.arrivees = '';
    return () => {
      delete document.documentElement.dataset.arrivees;
    };
  }, []);

  useEffect(() => {
    if (anime) vibrer(issue === 'victoire' ? [30, 60, 30, 60, 90] : [120]);
  }, [anime, issue]);

  return (
    <div className={`arrivees pk-arrivees arrivees--${issue}${anime ? ' arrivees--joue' : ''}`}>
      <Quai scene={scene} />
      {anime && <div className="arrivees-noir" aria-hidden="true" />}
      {anime && palier !== 'bas' && <div className="arrivees-eclair" aria-hidden="true" />}
      {tableau && (game.phase === 'match-over' ? <Terminus {...props} /> : <Manche {...props} />)}
    </div>
  );
}

function Manche({ room, game, syncing, commandes, local, onFermer }: ArriveesPocheProps): JSX.Element {
  const me = game.seat;
  const foe = opponentOf(me);
  const foeName = nameAtSeat(room, foe);
  const gagnant = game.roundWinner;
  const claimed = useStore((state) => state.claimed);
  const offset = useStore((state) => state.clockOffset);
  const claimedBy = claimed !== null && claimed.round === game.round ? claimed.seat : null;
  const [haut, bas] = titres(game, foeName, issueDe(game), claimedBy !== null && claimedBy === gagnant);

  return (
    <section className="pk-arrivee" role="dialog" aria-label={`Arrivées : ${haut}, ${bas}`}>
      <div className="pk-arrivee-corps">
        <p className="pk-arrivee-tete">
          <span>Arrivées</span>
          <span>
            Manche {game.round} · {local ? `${nameAtSeat(room, 0)} ` : ''}
            {game.scores[local ? 0 : me] ?? 0}–{game.scores[local ? 1 : foe] ?? 0}
            {local ? ` ${nameAtSeat(room, 1)}` : ''}
          </span>
        </p>
        <h2>
          <Enseigne texte={haut} max={46} delai={60} pas={60} />
        </h2>
        <Enseigne texte={bas} max={26} delai={420} pas={25} />
        <div className="pk-arrivee-code">
          <span>Le code de {foeName}</span>
          <CodeEnPalettes code={game.codes[foe] ?? null} colonnes={game.options.colonnes} delai={700} />
        </div>
        <CodeEnClair room={room} game={game} seat={me} local={local} />
        <p className="pk-arrivee-phrase">
          {roundReason(game, gagnant === null ? '' : nameAtSeat(room, gagnant), claimedBy)}
        </p>
      </div>
      <div className="pk-arrivee-bas">
        {!local && !game.canReady && (
          <p role="status">
            En attente de {foeName}{' '}
            <Deadline
              deadline={deadlineForSeat(room, foe)}
              durationMs={room.deadlineDurationMs}
              offset={offset}
              accent="#e8c37c"
              label="Temps pour enchaîner"
              compact
            />
          </p>
        )}
        <button type="button" className="pk-outil" onClick={onFermer}>
          Revoir la table
        </button>
        <button
          type="button"
          className="pk-composteur est-pret"
          onClick={commandes.enchainer}
          disabled={!game.canReady || syncing}
        >
          Manche suivante
        </button>
      </div>
    </section>
  );
}

/** Un code en fiches, et ce que l'autre en a fait. */
function CodeEnClair({
  room,
  game,
  seat,
  local,
}: {
  room: RoomView;
  game: GameView;
  seat: number;
  local: boolean;
}): JSX.Element {
  const chasseur = opponentOf(seat);
  const code = game.codes[seat] ?? null;
  const en = game.crackedIn[chasseur] ?? null;
  const nom = !local && chasseur === game.seat ? 'Vous' : nameAtSeat(room, chasseur);
  const vous = nom === 'Vous';
  return (
    <div className="pk-code-clair">
      <span>{!local && seat === game.seat ? 'Votre code' : `Le code de ${nameAtSeat(room, seat)}`}</span>
      <span className="pk-code-fiches">
        {(code ?? []).map((c, i) => (
          <Fiche key={i} colour={c} label={`Place ${String(i + 1)}, ${colourLabel(c)}`} />
        ))}
      </span>
      <span>
        {code === null
          ? 'Jamais composé'
          : en === null
            ? `${nom} ne l’${vous ? 'avez' : 'a'} pas trouvé`
            : `${nom} l’${vous ? 'avez' : 'a'} trouvé en ${String(en)} essai${en > 1 ? 's' : ''}`}
      </span>
    </div>
  );
}

function Terminus({ room, game, playerId, commandes, local }: ArriveesPocheProps): JSX.Element {
  const winner = game.winner;
  const mine = winner !== null && winner === game.seat;
  const peutRelancer = local || ((selectMe({ room, playerId })?.isHost ?? false) && room.status === 'finished');
  const nomGagnant = winner === null ? '' : nameAtSeat(room, winner);
  const verdict = winner === null ? 'MATCH NUL' : local ? `${nomGagnant.toUpperCase()} GAGNE` : mine ? 'GAGNÉ' : 'PERDU';
  const [gauche, droite] = local ? [0, 1] : [game.seat, opponentOf(game.seat)];

  return (
    <section className="pk-arrivee pk-terminus" aria-label={`Terminus : ${verdict}`}>
      <div className="pk-arrivee-corps">
        <p className="pk-arrivee-tete">
          <span>Terminus</span>
          <span>
            {local ? nameAtSeat(room, gauche) : 'Vous'} – {nameAtSeat(room, droite)}
          </span>
        </p>
        <div aria-hidden="true">
          <Enseigne texte={verdict} max={46} delai={80} pas={80} />
        </div>
      </div>
      <EcranFin
        id="TBP-004"
        className="tr-fin pk-fin"
        verdict={verdict}
        chiffre={`${String(game.scores[gauche] ?? 0)} — ${String(game.scores[droite] ?? 0)}`}
        lignes={[
          matchReason(game, nomGagnant),
          `${nomDuMode(game.options.mode, local)}, match en ${String(game.options.manches)}`,
          `${String(game.options.colonnes)} fiches, ${String(game.options.couleurs)} couleurs, ${String(game.options.essais)} essais`,
        ]}
        surRejouer={peutRelancer ? commandes.rejouer : undefined}
        actions={[{ libelle: local ? 'TERMINER' : 'QUITTER LA TABLE', surClic: commandes.quitter }]}
      >
        {!peutRelancer && <p className="tr-fin-note">L’hôte peut relancer une table.</p>}
        <CodeEnClair room={room} game={game} seat={droite} local={local} />
        <CodeEnClair room={room} game={game} seat={gauche} local={local} />
      </EcranFin>
    </section>
  );
}
