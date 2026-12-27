/**
 * Le grand moment, puis le tableau des arrivées.
 *
 * Fin de manche : le noir d'un tunnel, trois phares qui approchent, un éclair,
 * puis le tableau des arrivées tombe palette par palette — « CODE CASSÉ », en
 * combien d'essais, et le code de l'adversaire, enfin révélé, en palettes de
 * couleur qui tournent avant de se poser. En défaite, les phares sont rouges
 * et le tableau dit « CODE PERCÉ ».
 *
 * Le grand moment couvre tout l'écran mais ne capte aucun clic ; le tableau,
 * lui, n'apparaît qu'une fois le moment joué : c'est la fenêtre de fin de
 * manche, avec ses boutons. En mouvement réduit, on montre directement l'état
 * final — le quai, les phares arrêtés, le tableau déjà posé.
 *
 * Le moment tient dans les poses que la file d'affichage donne déjà à la fin
 * d'une manche (code cassé 1,1 s, fin de manche 1,4 s) : le tempo du jeu ne
 * change pas, la fenêtre de fin attend seulement la fin de la scène.
 */

import { EcranFin } from '@tombp/arcade';
import { useEffect, useRef, useState, type CSSProperties, type JSX } from 'react';

import { opponentOf, type GameView, type RoomView } from '@mastommind/engine';

import { colourLabel, colourOf } from '../anim/tokens.js';
import { SHAPE_PATH } from '../components/ColourChip.js';
import { leaveTable, ready, rematch } from '../lib/actions.js';
import { matchReason, roundReason } from '../lib/duel.js';
import { useQualite } from '../lib/qualite/index.js';
import { deadlineForSeat, nameAtSeat, selectMe, useStore } from '../lib/store.js';
import { Deadline } from '../components/Deadline.js';
import { Fiche } from './Fiche.js';
import { useCadre } from './geometrie.js';
import { Palettes } from './Palettes.js';

/** Durée du grand moment, en millisecondes (le tableau arrive à la fin). */
export const MOMENT_MS = 2100;

export type Issue = 'victoire' | 'defaite' | 'nulle';

export function issueDe(game: GameView): Issue {
  const gagnant = game.phase === 'match-over' ? game.winner : game.roundWinner;
  if (gagnant === null) return 'nulle';
  return gagnant === game.seat ? 'victoire' : 'defaite';
}

export interface ArriveesProps {
  room: RoomView;
  game: GameView;
  syncing: boolean;
  playerId: string | null;
  /** Le moment se joue : tunnel, phares, éclair. Faux : on montre l'état final. */
  joue: boolean;
  /** Le tableau peut s'afficher (moment fini, file rattrapée). */
  tableau: boolean;
  onFermer: () => void;
}

export function Arrivees({ room, game, syncing, playerId, joue, tableau, onFermer }: ArriveesProps): JSX.Element {
  const { mouvement, palier } = useQualite();
  const cadre = useCadre();
  const issue = issueDe(game);
  const anime = joue && mouvement === 'plein';
  const scene = {
    transform: `translate(${cadre.ox.toFixed(2)}px, ${cadre.oy.toFixed(2)}px) scale(${cadre.echelle.toFixed(5)})`,
  } as CSSProperties;

  // Le noir du tunnel reste noir : les annonces attendent la fin de la scène.
  // Un attribut sur la racine plutôt qu'un `:has()`, qui ferait revérifier la
  // feuille de style à chaque battement de palette.
  useEffect(() => {
    if (!anime) return;
    document.documentElement.dataset.moment = 'tunnel';
    return () => {
      delete document.documentElement.dataset.moment;
    };
  }, [anime]);

  return (
    <div
      className={`arrivees arrivees--${issue}${anime ? ' arrivees--joue' : ''}`}
      data-palier-moment={palier}
      data-moment={anime ? 'tunnel' : 'pose'}
    >
      <Quai scene={scene} />
      {anime && <div className="arrivees-noir" aria-hidden="true" />}
      {anime && palier !== 'bas' && <div className="arrivees-eclair" aria-hidden="true" />}
      {tableau && (
        <div className="tr-scene arrivees-scene" style={scene}>
          {game.phase === 'match-over' ? (
            <Terminus room={room} game={game} playerId={playerId} />
          ) : (
            <TableauManche room={room} game={game} syncing={syncing} issue={issue} onFermer={onFermer} />
          )}
        </div>
      )}
    </div>
  );
}

/** Les rails, les poteaux et les trois phares, en coordonnées de scène. */
export function Quai({ scene }: { scene: CSSProperties }): JSX.Element {
  return (
    <div className="arrivees-quai" aria-hidden="true">
      <div className="tr-scene" style={scene}>
        <svg viewBox="0 0 1920 1080" className="arrivees-rails">
          <g stroke="#3d4450" strokeWidth="6" fill="none">
            <path d="M960 700 L120 1080" />
            <path d="M960 700 L1800 1080" />
            <path d="M960 700 L620 1080" stroke="#5a6170" strokeWidth="10" />
            <path d="M960 700 L1300 1080" stroke="#5a6170" strokeWidth="10" />
          </g>
          <g fill="#1a1e24">
            <rect x="300" y="380" width="14" height="560" />
            <rect x="1606" y="380" width="14" height="560" />
            <rect x="560" y="520" width="8" height="270" />
            <rect x="1352" y="520" width="8" height="270" />
          </g>
          <g fill="#ffcf8a" opacity=".7">
            <circle cx="307" cy="380" r="16" />
            <circle cx="1613" cy="380" r="16" />
            <circle cx="564" cy="520" r="9" />
            <circle cx="1356" cy="520" r="9" />
          </g>
        </svg>
        <div className="arrivees-phares">
          <i />
          <i />
          <i />
        </div>
      </div>
    </div>
  );
}

/** Les deux lignes du haut du tableau, selon l'issue et le point de vue. */
export function titres(game: GameView, foeName: string, issue: Issue, reclamee: boolean): [string, string] {
  const me = game.seat;
  const foe = opponentOf(me);
  const essais = (n: number) => `${String(n)} ESSAI${n > 1 ? 'S' : ''}`;
  // Manche réclamée (R73 bis, R81 bis) : personne n'a cassé ce code-là, le
  // contrôleur a sifflé la fin.
  if (reclamee && issue === 'victoire') return ['VOIE LIBRE', 'MANCHE RÉCLAMÉE'];
  if (reclamee && issue === 'defaite') return ['VOIE BARRÉE', 'MANCHE RÉCLAMÉE'];
  if (issue === 'victoire') {
    const n = game.crackedIn[me] ?? null;
    return n === null ? ['VOIE LIBRE', 'MANCHE GAGNÉE'] : ['CODE CASSÉ', `EN ${essais(n)}, VOIE LIBRE`];
  }
  if (issue === 'defaite') {
    const n = game.crackedIn[foe] ?? null;
    const nom = foeName.toUpperCase().slice(0, 12);
    return n === null ? ['VOIE BARRÉE', 'MANCHE PERDUE'] : ['CODE PERCÉ', `${nom}, EN ${essais(n)}`];
  }
  return ['MANCHE NULLE', 'ON LA REJOUE'];
}

function TableauManche({
  room,
  game,
  syncing,
  issue,
  onFermer,
}: {
  room: RoomView;
  game: GameView;
  syncing: boolean;
  issue: Issue;
  onFermer: () => void;
}): JSX.Element {
  const me = game.seat;
  const foe = opponentOf(me);
  const foeName = nameAtSeat(room, foe);
  const gagnant = game.roundWinner;
  const claimed = useStore((state) => state.claimed);
  const claimedBy = claimed !== null && claimed.round === game.round ? claimed.seat : null;
  const [haut, bas] = titres(game, foeName, issue, claimedBy !== null && claimedBy === gagnant);
  const leSien = game.codes[foe] ?? null;
  const leMien = game.codes[me] ?? null;
  const bouton = useRef<HTMLButtonElement>(null);
  const offset = useStore((state) => state.clockOffset);
  useEffect(() => {
    bouton.current?.focus({ preventScroll: true });
  }, []);

  return (
    <section className="grand" role="dialog" aria-modal="false" aria-label={`Arrivées : ${haut}, ${bas}`}>
      <div className="grand-tete">
        <span>Arrivées</span>
        <span>Manche {game.round}</span>
      </div>
      <h2 className="grand-gros">
        <Palettes texte={haut} className="vl-gros" delai={60} pas={60} />
      </h2>
      <p className="grand-moyen">
        <Palettes texte={bas} className="vl-moyen" delai={420} pas={25} />
      </p>
      <div className="grand-code">
        <span className="grand-code-lib">Le code de {foeName}</span>
        <CodeEnPalettes code={leSien} colonnes={game.options.colonnes} delai={700} />
      </div>
      <p className="grand-mien">
        <span>Votre code</span>
        <span className="grand-mien-fiches">
          {(leMien ?? []).map((c, i) => (
            <Fiche key={i} colour={c} label={`Colonne ${String(i + 1)}, ${colourLabel(c)}`} />
          ))}
        </span>
        <span>
          {(game.crackedIn[foe] ?? null) === null
            ? `${foeName} ne l’a pas trouvé`
            : `${foeName} l’a trouvé en ${String(game.crackedIn[foe])} essai${(game.crackedIn[foe] ?? 0) > 1 ? 's' : ''}`}
        </span>
      </p>
      <p className="grand-phrase">{roundReason(game, gagnant === null ? '' : nameAtSeat(room, gagnant), claimedBy)}</p>
      <div className="grand-bas">
        <button
          ref={bouton}
          type="button"
          className="bouton-orange"
          onClick={() => void ready()}
          disabled={!game.canReady || syncing}
        >
          {game.canReady ? 'Manche suivante' : 'En attente de votre adversaire…'}
        </button>
        <button type="button" className="bouton-sombre" onClick={onFermer}>
          Revoir la table
        </button>
      </div>
      <p className="grand-prets">
        {game.ready.map((flag, seat) => `${nameAtSeat(room, seat)} ${flag ? '✓ prêt' : '…'}`).join('   ·   ')}
        <Deadline
          deadline={deadlineForSeat(room, me)}
          durationMs={room.deadlineDurationMs}
          offset={offset}
          accent="#e8c37c"
          label="Temps pour enchaîner"
          compact
        />
      </p>
    </section>
  );
}

/**
 * Le code révélé, en palettes de couleur : chacune tourne sur quelques teintes
 * avant de se poser sur la vraie. Sous chaque palette, le nom de la couleur ;
 * sur la palette, sa forme — la couleur n'est jamais seule.
 */
export function CodeEnPalettes({
  code,
  colonnes,
  delai,
}: {
  code: readonly number[] | null;
  colonnes: number;
  delai: number;
}): JSX.Element {
  const { mouvement, palier } = useQualite();
  const fixe = mouvement === 'reduit';
  const tours = palier === 'bas' ? 3 : 5;
  const [pas, setPas] = useState(fixe || code === null ? 99 : 0);
  const cases = useRef<(HTMLSpanElement | null)[]>([]);

  useEffect(() => {
    if (fixe || code === null) {
      setPas(99);
      return;
    }
    let n = 0;
    let id: ReturnType<typeof setInterval> | undefined;
    const debut = setTimeout(() => {
      id = setInterval(() => {
        n += 1;
        setPas(n);
        for (const el of cases.current) {
          el?.animate?.([{ transform: 'scaleY(1)' }, { transform: 'scaleY(0.08)' }, { transform: 'scaleY(1)' }], {
            duration: 140,
          });
        }
        if (n > tours + colonnes) clearInterval(id);
      }, 150);
    }, delai);
    return () => {
      clearTimeout(debut);
      if (id !== undefined) clearInterval(id);
    };
  }, [code, fixe, tours, colonnes, delai]);

  if (code === null) {
    return (
      <span className="code-palettes">
        <span className="code-vide">Jamais composé — manche interrompue</span>
      </span>
    );
  }
  return (
    <span className="code-palettes" role="list" aria-label="Le code révélé">
      {code.map((vrai, j) => {
        const pose = pas >= tours + j;
        const montre = pose ? vrai : (vrai + pas + j + 1) % 6;
        const c = colourOf(montre);
        return (
          <span key={j} className="code-palette" role="listitem" aria-label={pose ? colourLabel(vrai) : 'en train de tourner'}>
            <span
              ref={(el) => {
                cases.current[j] = el;
              }}
              className="code-volet"
              style={{ '--vc': c.hue, '--vi': c.ink } as CSSProperties}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d={SHAPE_PATH[c.shape]} />
              </svg>
            </span>
            <span className="code-nom" aria-hidden="true">
              {pose ? c.name : '…'}
            </span>
          </span>
        );
      })}
    </span>
  );
}

/** Fin de match : le terminus, sur le gabarit commun de la collection. */
function Terminus({ room, game, playerId }: { room: RoomView; game: GameView; playerId: string | null }): JSX.Element {
  const me = selectMe({ room, playerId });
  const isHost = me?.isHost ?? false;
  const winner = game.winner;
  const mine = winner !== null && winner === game.seat;
  const peutRelancer = isHost && room.status === 'finished';
  const verdict = winner === null ? 'MATCH NUL' : mine ? 'GAGNÉ' : 'PERDU';
  const mode = game.options.mode === 'simultane' ? 'Duel simultané' : 'Chacun son tour';
  const manches = `${String(game.target)} manche${game.target > 1 ? 's' : ''} gagnante${game.target > 1 ? 's' : ''}`;
  const foe = opponentOf(game.seat);

  return (
    <section className="grand grand--terminus" aria-label={`Terminus : ${verdict}`}>
      <div className="grand-tete">
        <span>Arrivées — terminus</span>
        <span>Match en {game.options.manches}</span>
      </div>
      <div className="grand-gros" aria-hidden="true">
        <Palettes texte={verdict} className="vl-gros" delai={80} pas={90} />
      </div>
      <EcranFin
        id="TBP-004"
        className="tr-fin"
        verdict={verdict}
        chiffre={`${String(game.scores[game.seat] ?? 0)} — ${String(game.scores[foe] ?? 0)}`}
        lignes={[
          matchReason(game, winner === null ? '' : nameAtSeat(room, winner)),
          `${mode}, ${manches}`,
          `Code de ${String(game.options.colonnes)} colonnes, ${String(game.options.couleurs)} couleurs, ${String(game.options.essais)} essais`,
        ]}
        surRejouer={peutRelancer ? () => void rematch() : undefined}
        actions={[{ libelle: 'QUITTER LA TABLE', surClic: () => void leaveTable() }]}
      >
        {!peutRelancer && <p className="tr-fin-note">L’hôte peut relancer une table depuis le salon.</p>}
        <div className="tr-fin-codes">
          {game.codes.map((code, seat) => (
            <div key={seat} className="tr-fin-code">
              <span>Code de {nameAtSeat(room, seat)}</span>
              {code === null ? (
                <small>Jamais composé — manche interrompue</small>
              ) : (
                <span className="tr-fin-fiches">
                  {code.map((c, i) => (
                    <Fiche key={i} colour={c} label={`Colonne ${String(i + 1)}, ${colourLabel(c)}`} />
                  ))}
                </span>
              )}
              <small>
                {code === null
                  ? ''
                  : (game.crackedIn[opponentOf(seat)] ?? null) === null
                  ? `${nameAtSeat(room, opponentOf(seat))} ne l’a pas trouvé`
                  : `${nameAtSeat(room, opponentOf(seat))} l’a trouvé en ${String(game.crackedIn[opponentOf(seat)])} essais`}
              </small>
            </div>
          ))}
        </div>
      </EcranFin>
    </section>
  );
}
