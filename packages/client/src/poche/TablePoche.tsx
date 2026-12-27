/**
 * La table au téléphone : le jeu de voyage ouvert dans la main.
 *
 * En haut, deux étiquettes (une par joueur) qui portent le score, l'avancée et,
 * pour le plateau qu'on ne regarde pas, le dernier verdict : on suit
 * l'adversaire sans quitter son plateau, et l'on touche son étiquette — ou l'on
 * balaie le plateau — pour aller voir le sien. Sur une tablette, les deux
 * plateaux sont côte à côte.
 * Au milieu, le plateau. En bas, le poste du pouce (`Dock.tsx`).
 *
 * Sert aussi la partie sur un seul téléphone (`local`) : il n'y a alors pas de
 * « vous », chacun est nommé, et le plateau montré est celui de qui joue.
 */

import { useCallback, useEffect, useRef, useState, type JSX, type PointerEvent as Appui, type ReactNode } from 'react';

import { ALL_SEATS, opponentOf, type GameView, type RoomView } from '@mastommind/engine';

import { Deadline } from '../components/Deadline.js';
import { formatCountdown, useRemaining } from '../lib/clock.js';
import { markCounts, outcomeOf } from '../lib/duel.js';
import { useGrandEcran } from '../lib/telephone.js';
import { useReclamation } from '../lib/reclamation.js';
import { codeTireAuHasard, deadlineForSeat, nameAtSeat, useStore, visibleAttempts } from '../lib/store.js';
import { Carnet } from '../train/Carnet.js';
import { Fiche } from '../train/Fiche.js';
import { useMoment } from '../train/useMoment.js';
import { texturesHall, texturesWagon } from '../train/textures.js';
import { ArriveesPoche } from './ArriveesPoche.js';
import { EN_LIGNE, type Commandes } from './commandes.js';
import { Dock } from './Dock.js';
import { PlateauPoche } from './PlateauPoche.js';

/** Sur un seul téléphone, le verdict reste sous les yeux avant de changer de main. */
const LECTURE_MS = 900;

export function TablePoche({
  room,
  game,
  commandes = EN_LIGNE,
  local = false,
}: {
  room: RoomView;
  game: GameView;
  commandes?: Commandes;
  local?: boolean;
}): JSX.Element {
  const shown = useStore((state) => state.shown);
  const beat = useStore((state) => state.beat);
  const syncing = useStore((state) => state.syncing);
  const playerId = useStore((state) => state.playerId);
  const offset = useStore((state) => state.clockOffset);
  useEffect(() => {
    texturesHall();
    texturesWagon();
  }, []);

  const me = game.seat;
  const foe = opponentOf(me);
  const foeName = nameAtSeat(room, foe);
  const options = game.options;
  const shot = beat?.event.type === 'guess-made' ? beat.event : null;

  const finished = game.phase === 'round-over' || game.phase === 'match-over';
  const closing = beat?.event.type === 'round-over' || beat?.event.type === 'match-over';
  const showRoundOver = finished && (!syncing || closing === true);
  const { enCours } = useMoment(beat, finished, game.round);
  const [revoir, setRevoir] = useState(false);
  useEffect(() => {
    if (!finished) setRevoir(false);
  }, [finished]);

  const essaisDe = (seat: number) =>
    visibleAttempts(seat === me ? game.myAttempts : game.attemptsOnMyCode, shown[seat] ?? 0);
  const miens = essaisDe(me);
  const monIssue = outcomeOf(game, me);

  /* ---------------- Quel plateau on regarde ---------------- */

  const [choisi, setChoisi] = useState<number | null>(null);
  const [tenu, setTenu] = useState<number | null>(null);
  const joueur = shot?.seat ?? null;
  // Un seul téléphone : le verdict de l'un reste affiché un instant, puis le
  // plateau de l'autre arrive tout seul.
  useEffect(() => {
    if (!local || joueur === null) return;
    setChoisi(null);
    setTenu(joueur);
    return () => {
      setTimeout(() => setTenu((t) => (t === joueur ? null : t)), LECTURE_MS);
    };
  }, [local, joueur]);
  const vue = tenu ?? choisi ?? me;
  // Sur une tablette, les deux plateaux tiennent côte à côte : rien à choisir.
  const large = useGrandEcran();

  const depart = useRef<{ x: number; y: number } | null>(null);
  const balayer = (event: Appui) => {
    const d = depart.current;
    depart.current = null;
    if (d === null) return;
    const dx = event.clientX - d.x;
    if (Math.abs(dx) < 60 || Math.abs(event.clientY - d.y) > 50) return;
    setTenu(null);
    setChoisi(dx < 0 ? ordre[1] : ordre[0]);
  };
  const ordre: [number, number] = local ? [0, 1] : [me, foe];

  /* ---------------- La saisie ---------------- */

  const chasse = game.phase === 'guessing' && game.canGuess && monIssue === null;
  // À chacun son temps : la scène du dernier essai se joue encore quand le
  // moteur attend déjà le code suivant. On la laisse finir.
  const scene = syncing && game.leg === 1 && beat?.event.type !== 'round-started';
  const composition = game.phase === 'composing' && !scene;
  const compose = composition && game.canSubmitCode;
  const envoyer = useCallback(
    (code: number[]) => (compose ? commandes.sceller(code) : commandes.proposer(code)),
    [commandes, compose],
  );

  const reclamation = useReclamation(room, me, offset);
  const action =
    !finished && reclamation.etat === 'possible'
      ? { libelle: 'Réclamer la manche', surClic: commandes.reclamer }
      : finished && revoir
        ? { libelle: 'Tableau des arrivées', surClic: () => setRevoir(false) }
        : undefined;

  const plateau = (seat: number) => {
    const cherche = nameAtSeat(room, opponentOf(seat));
    const code = syncing && finished ? null : (game.codes[opponentOf(seat)] ?? null);
    return (
      <PlateauPoche
        key={seat}
        label={`Plateau de ${nameAtSeat(room, seat)}, qui cherche le code de ${cherche}`}
        attempts={essaisDe(seat)}
        allowed={game.attemptsAllowed[seat] ?? options.essais}
        colonnes={options.colonnes}
        latestIndex={shot !== null && shot.seat === seat ? shot.index : null}
        casse={outcomeOf(game, seat) === 'cracked'}
        volet={{
          titre: local || (seat === me && code === null) ? `Code de ${cherche}` : seat === me ? 'Son code' : 'Votre code',
          code,
          note: (
            <>
              Manche {game.round}
              <span>match en {options.manches}</span>
            </>
          ),
        }}
      />
    );
  };
  const manche = `Manche ${String(game.round)}, match en ${String(options.manches)}`;

  return (
    <div className="pk pk-table" data-local={local ? '' : undefined}>
      <header className="pk-tete">
        <div className="pk-etiquettes" role="tablist" aria-label="Les deux plateaux">
          {ordre.map((seat) => (
            <Etiquette
              key={seat}
              room={room}
              game={game}
              seat={seat}
              nom={!local && seat === me ? 'Vous' : nameAtSeat(room, seat)}
              essais={essaisDe(seat)}
              vue={(large ? me : vue) === seat && !composition}
              trait={local && !finished && seat === me}
              frappe={joueur === seat}
              offset={offset}
              onVoir={() => {
                setTenu(null);
                setChoisi(seat);
              }}
            />
          ))}
        </div>
        <Carnet
          poche
          actions={
            local ? (
              <Abandon question="Terminer cette partie ?" libelle="Terminer la partie" onOui={commandes.quitter} />
            ) : game.phase === 'match-over' ? undefined : (
              <Abandon question="Abandonner le match ?" libelle="Abandonner le match" onOui={commandes.abandonner} />
            )
          }
        />
      </header>

      <main
        className="pk-scene"
        onPointerDown={(event) => {
          depart.current = event.isPrimary && !composition ? { x: event.clientX, y: event.clientY } : null;
        }}
        onPointerUp={balayer}
        onPointerCancel={() => (depart.current = null)}
      >
        {composition ? (
          <Atelier room={room} game={game} local={local} offset={offset} manche={manche} />
        ) : (
          (large ? ordre : [vue]).map(plateau)
        )}
      </main>

      <Dock
        options={options}
        rang={`${compose ? 'code' : 'rang'}-${String(me)}-${String(game.round)}-${String(game.leg)}-${String(miens.length)}`}
        actif={compose || chasse}
        disabled={syncing}
        secret={composition}
        onSubmit={envoyer}
        precedents={miens.map((attempt) => attempt.guess)}
        action={action}
        aQui={!chasse || reclamation.etat === 'contre-moi' ? undefined : local ? nameAtSeat(room, me) : 'À vous'}
        siege={ordre.indexOf(me)}
        onSaisie={() => {
          setTenu(null);
          setChoisi(null);
        }}
        consigne={
          <Consigne
            room={room}
            game={game}
            local={local}
            compose={compose}
            chasse={chasse}
            offset={offset}
            reclamation={reclamation}
          />
        }
      />

      {finished && (enCours || (showRoundOver && !revoir)) && (
        <ArriveesPoche
          room={room}
          game={game}
          syncing={syncing}
          playerId={playerId}
          joue={enCours}
          tableau={showRoundOver && !enCours}
          commandes={commandes}
          local={local}
          onFermer={() => setRevoir(true)}
        />
      )}
    </div>
  );
}

/** L'étiquette d'un joueur : ses manches, son avancée, son dernier verdict. */
function Etiquette({
  room,
  game,
  seat,
  nom,
  essais,
  vue,
  trait,
  frappe,
  offset,
  onVoir,
}: {
  room: RoomView;
  game: GameView;
  seat: number;
  nom: string;
  essais: ReturnType<typeof visibleAttempts>;
  vue: boolean;
  /** Un seul téléphone : c'est à lui de jouer. */
  trait: boolean;
  frappe: boolean;
  offset: number | null;
  onVoir: () => void;
}): JSX.Element {
  const alloues = game.attemptsAllowed[seat] ?? game.options.essais;
  const dernier = essais[essais.length - 1];
  const verdict = dernier === undefined ? null : markCounts(dernier.mark, game.options.colonnes);
  const score = game.scores[seat] ?? 0;
  const echeance = deadlineForSeat(room, seat);
  // La place est comptée : le mot s'efface devant un verdict ou un temps.
  const seul = echeance === null && (verdict === null || vue);
  const absent = room.players.find((p) => p.seat === seat)?.connected === false;
  return (
    <button
      type="button"
      role="tab"
      aria-selected={vue}
      className={`pk-etiquette${frappe ? ' est-frappee' : ''}${trait ? ' a-la-main' : ''}`}
      onClick={onVoir}
      aria-label={`${nom} : ${String(score)} manche${score > 1 ? 's' : ''}, ${String(essais.length)} essai${
        essais.length > 1 ? 's' : ''
      } sur ${String(alloues)}${
        verdict === null ? '' : `, dernier verdict ${String(verdict.exact)} bien placés et ${String(verdict.colour)} mal placés`
      }`}
    >
      <span className="pk-etiquette-nom">
        <b>{nom}</b>
        <span className="pk-score" aria-hidden="true">
          {score}
        </span>
      </span>
      <span className="pk-etiquette-essais" aria-hidden="true">
        {absent ? (
          'Absent'
        ) : (
          <>
            <span>
              {essais.length}/{alloues}
              {seul && <span className="pk-etiquette-mot"> essais</span>}
            </span>
            {verdict !== null && !vue && (
              <span className="compte">
                <b className="compte-noir">{verdict.exact}</b>
                <b className="compte-blanc">{verdict.colour}</b>
              </span>
            )}
          </>
        )}
        <Deadline
          deadline={echeance}
          durationMs={room.deadlineDurationMs}
          offset={offset}
          accent="#ffd79a"
          label={`Temps de ${nom}`}
          compact
        />
      </span>
    </button>
  );
}

/** Pendant la composition : ce qu'on fait, et où en est l'autre. */
function Atelier({
  room,
  game,
  local,
  offset,
  manche,
}: {
  room: RoomView;
  game: GameView;
  local: boolean;
  offset: number | null;
  manche: string;
}): JSX.Element {
  const me = game.seat;
  const foe = opponentOf(me);
  const foeName = nameAtSeat(room, foe);
  const { colonnes, doublons } = game.options;
  const monCode = game.codes[me] ?? null;
  const scelles = ALL_SEATS.filter((seat) => game.submitted[seat] === true);

  let titre: ReactNode;
  let detail: ReactNode;
  if (game.canSubmitCode) {
    titre = local ? `${nameAtSeat(room, me)}, composez votre code` : 'Composez votre code secret';
    detail = `${foeName} devra retrouver ces ${String(colonnes)} fiches, dans l’ordre. ${
      doublons ? 'Une couleur peut revenir.' : 'Toutes les couleurs doivent être différentes.'
    } Une fois scellé, il ne change plus.`;
  } else if (monCode !== null) {
    titre = codeTireAuHasard(room, me) ? 'Votre code a été tiré au hasard' : 'Votre code est scellé';
    detail = `${foeName} compose encore le sien.`;
  } else {
    titre = `${foeName} compose son code`;
    detail = 'Vous le chercherez dès qu’il sera scellé.';
  }

  return (
    <section className="pk-atelier" aria-label="Composition du code">
      <p className="pk-atelier-manche">{manche}</p>
      <h2>{titre}</h2>
      <p>{detail}</p>
      {monCode !== null && (
        <span className="pk-atelier-code">
          {monCode.map((c, i) => (
            <Fiche key={i} colour={c} />
          ))}
        </span>
      )}
      <Deadline
        deadline={deadlineForSeat(room, me)}
        durationMs={room.deadlineDurationMs}
        offset={offset}
        accent="#ffd79a"
        label="Temps pour composer"
      />
      <ul className="pk-scelles">
        {game.coders.map((seat) => (
          <li key={seat} className={scelles.includes(seat) ? 'est-scelle' : ''}>
            <b>{!local && seat === me ? 'Vous' : nameAtSeat(room, seat)}</b>
            {scelles.includes(seat) ? (codeTireAuHasard(room, seat) ? 'tiré au hasard' : 'scellé') : 'compose…'}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Une phrase, sur la fente du composteur : ce que la table attend. */
function Consigne({
  room,
  game,
  local,
  compose,
  chasse,
  offset,
  reclamation,
}: {
  room: RoomView;
  game: GameView;
  local: boolean;
  compose: boolean;
  chasse: boolean;
  offset: number | null;
  reclamation: ReturnType<typeof useReclamation>;
}): JSX.Element {
  const foe = opponentOf(game.seat);
  const foeName = nameAtSeat(room, foe);
  const n = game.options.colonnes;
  const echeance =
    reclamation.etat === 'en-cours' || reclamation.etat === 'contre-moi'
      ? reclamation.deadline
      : reclamation.etat === 'bientot'
        ? reclamation.at
        : null;
  const reste = useRemaining(echeance, offset);

  if (reclamation.etat === 'contre-moi') return <>Le contrôleur siffle : proposez avant {formatCountdown(reste)}</>;
  if (reclamation.etat === 'en-cours') return <>Réclamé : {foeName} a {formatCountdown(reste)} pour jouer</>;
  if (reclamation.etat === 'possible') return <>{foeName} ne propose plus depuis deux minutes</>;
  if (compose) return <>Posez {n} fiches sur le billet</>;
  if (chasse) return local ? <>À {nameAtSeat(room, game.seat)} de chercher</> : <>À vous : posez {n} fiches</>;
  if (game.phase === 'match-over') return <>Le match est joué</>;
  if (game.phase === 'round-over') return <>Manche terminée</>;
  if (game.phase === 'composing') return <>{foeName} compose son code…</>;
  if (reclamation.etat === 'bientot') return <>Manche à réclamer dans {formatCountdown(reste)}</>;
  const issue = outcomeOf(game, game.seat);
  if (issue === 'exhausted') return <>Plus d’essais : {foeName} cherche encore</>;
  return <>{foeName} cherche votre code</>;
}

function Abandon({ question, libelle, onOui }: { question: string; libelle: string; onOui: () => void }): JSX.Element {
  const [demande, setDemande] = useState(false);
  if (!demande) {
    return (
      <button type="button" className="carnet-action" onClick={() => setDemande(true)}>
        {libelle}
      </button>
    );
  }
  return (
    <span className="carnet-confirme">
      {question}
      <button type="button" className="carnet-action carnet-action--danger" onClick={onOui}>
        Oui
      </button>
      <button type="button" className="carnet-action" onClick={() => setDemande(false)}>
        Non
      </button>
    </span>
  );
}
