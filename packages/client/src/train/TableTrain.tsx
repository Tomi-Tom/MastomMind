/**
 * La table du wagon-restaurant : le duel, en 16:9.
 *
 * Mon plateau à gauche, celui de l'adversaire à droite (un peu plus loin,
 * donc un peu plus petit), la réserve de fiches sur son présentoir, et au
 * centre la lampe, le chevalet de la table (le score), la consigne et la
 * poinçonneuse du contrôleur, qui composte la rangée.
 *
 * Ce qui est jouable vient toujours de `game` — la vérité du serveur ; ce qui
 * est dessiné vient de `shown`, que la file d'affichage fait avancer battement
 * par battement (voir `screens/Duel.tsx`). Le code adverse reste sous son
 * volet jusqu'à la fin de la manche.
 */

import { useCallback, useEffect, useRef, useState, type CSSProperties, type JSX } from 'react';

import { opponentOf, type GameView, type RoomView } from '@mastommind/engine';

import { colourLabel, colourOf, prefersReducedMotion } from '../anim/tokens.js';
import { Deadline } from '../components/Deadline.js';
import { claimRound, guess, ready, resign, submitCode } from '../lib/actions.js';
import { formatCountdown, useRemaining } from '../lib/clock.js';
import { outcomeOf, taskOf } from '../lib/duel.js';
import { qualite } from '../lib/qualite/index.js';
import { useReclamation } from '../lib/reclamation.js';
import { codeTireAuHasard, deadlineForSeat, nameAtSeat, useStore, visibleAttempts } from '../lib/store.js';
import { Arrivees, MOMENT_MS } from './Arrivees.js';
import { BilletReclamation } from './Billet.js';
import { Carnet } from './Carnet.js';
import { Fiche } from './Fiche.js';
import { ECHELLE_LUI, mesures, PLATEAU_LUI, PLATEAU_MOI } from './geometrie.js';
import { Plateau } from './Plateau.js';
import { useSaisie } from './useSaisie.js';
import { Wagon } from './Wagon.js';

export function TableTrain({ room, game }: { room: RoomView; game: GameView }): JSX.Element {
  const shown = useStore((state) => state.shown);
  const beat = useStore((state) => state.beat);
  const syncing = useStore((state) => state.syncing);
  const playerId = useStore((state) => state.playerId);
  const clockOffset = useStore((state) => state.clockOffset);

  const me = game.seat;
  const foe = opponentOf(me);
  const myName = nameAtSeat(room, me);
  const foeName = nameAtSeat(room, foe);
  const task = taskOf(game);
  const options = game.options;

  const mine = visibleAttempts(game.myAttempts, shown[me] ?? 0);
  const theirs = visibleAttempts(game.attemptsOnMyCode, shown[foe] ?? 0);
  const shot = beat?.event.type === 'guess-made' ? beat.event : null;

  const finished = game.phase === 'round-over' || game.phase === 'match-over';
  const closing = beat?.event.type === 'round-over' || beat?.event.type === 'match-over';
  const showRoundOver = finished && (!syncing || closing === true);

  const hunting = game.phase === 'guessing' && game.decoders.includes(me);
  const composing = game.canSubmitCode;
  const myOutcome = outcomeOf(game, me);
  const foeOutcome = outcomeOf(game, foe);
  const myCode = game.codes[me] ?? null;
  const foeCode = game.codes[foe] ?? null;
  // Réclamer la manche (R73 bis, R81 bis) : `claimableAt` est indexé par siège.
  const reclamation = useReclamation(room, me, clockOffset);

  /* ---------------- Le grand moment ---------------- */

  const [moment, setMoment] = useState<{ cle: string; fini: boolean } | null>(null);
  const [revoir, setRevoir] = useState(false);
  const joue = useRef('');
  const minuterie = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cleManche = `${String(game.round)}`;
  useEffect(
    () => () => {
      if (minuterie.current !== null) clearTimeout(minuterie.current);
    },
    [],
  );

  useEffect(() => {
    if (beat === null || !finished) return;
    const type = beat.event.type;
    if (type !== 'code-cracked' && type !== 'round-over' && type !== 'attempts-exhausted' && type !== 'match-over') return;
    if (joue.current === cleManche) return;
    joue.current = cleManche;
    if (prefersReducedMotion() || qualite().etat().mouvement === 'reduit') {
      setMoment({ cle: cleManche, fini: true });
      return;
    }
    setMoment({ cle: cleManche, fini: false });
    window.dispatchEvent(new CustomEvent('mastommind:moment', { detail: { round: game.round } }));
    // La minuterie ne dépend pas des battements suivants : la fin de manche
    // arrive pendant la scène, et elle ne doit pas l'interrompre.
    if (minuterie.current !== null) clearTimeout(minuterie.current);
    minuterie.current = setTimeout(() => setMoment({ cle: cleManche, fini: true }), MOMENT_MS);
    // Le moment se déclenche sur le battement, pas sur chaque rendu.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [beat?.id]);

  // Nouvelle manche : la scène et « revoir la table » repartent à zéro.
  useEffect(() => {
    if (!finished) {
      setMoment(null);
      setRevoir(false);
    }
  }, [finished]);

  const momentEnCours = moment !== null && !moment.fini;
  const tableau = showRoundOver && !momentEnCours;
  const surcouche = finished && (momentEnCours || (showRoundOver && !revoir));

  /* ---------------- La saisie ---------------- */

  const envoyer = useCallback(
    (values: number[]) => {
      if (composing) void submitCode(values);
      else void guess(values);
    },
    [composing],
  );
  const saisieActive = (composing || (hunting && game.canGuess && myOutcome === null)) && !surcouche;
  const saisie = useSaisie({
    options,
    rang: composing ? `code-${cleManche}-${String(game.leg)}` : `rang-${cleManche}-${String(mine.length)}`,
    actif: saisieActive,
    disabled: composing ? syncing : !game.canGuess || syncing,
    onSubmit: envoyer,
  });

  /* ---------------- Les plateaux ---------------- */

  const allowedMoi = game.attemptsAllowed[me] ?? options.essais;
  const allowedLui = game.attemptsAllowed[foe] ?? options.essais;
  const mMoi = mesures(allowedMoi, options.colonnes);
  const mLui = mesures(allowedLui, options.colonnes, ECHELLE_LUI);
  const live = hunting && myOutcome === null && mine.length < allowedMoi && !composing;
  const voletOuvert = foeCode !== null && !syncing;
  const foeSealed = game.submitted[foe] ?? false;

  // Code tiré par le serveur (R54 bis) : `autoCoded` est indexé par siège, et
  // reste vrai pour qui recharge la page.
  const monCodeTire = codeTireAuHasard(room, me);
  const sonCodeTire = codeTireAuHasard(room, foe);
  const legendeMoi =
    game.phase === 'composing'
      ? game.coders.includes(foe)
        ? foeSealed
          ? sonCodeTire
            ? `${foeName} n’a pas composé à temps : code tiré au hasard`
            : `${foeName} a scellé son code`
          : `${foeName} compose son code…`
        : `${foeName} ne compose pas ce temps-ci`
      : voletOuvert
        ? 'Le code, enfin révélé'
        : sonCodeTire
          ? 'Tiré au hasard par le contrôleur, caché jusqu’à la fin'
          : 'Caché jusqu’à la fin de la manche';

  const legendeLui = composing
    ? 'Votre code secret : posez vos fiches ici'
    : myCode === null
      ? 'Vous ne composez pas ce temps-ci'
      : monCodeTire
        ? `Temps écoulé : le contrôleur a tiré votre code au hasard`
        : `Votre code, que ${foeName} ne voit pas`;

  /* ---------------- La poinçonneuse ---------------- */

  const poincon: { lib: string; sous: string; pret: boolean; action: (() => void) | null } = composing
    ? { lib: 'Sceller', sous: 'votre code (Entrée)', pret: saisie.full && !syncing, action: saisie.full ? saisie.submit : null }
    : live
      ? {
          lib: saisie.armed ? 'Envoi…' : 'Composter',
          sous: 'la rangée (Entrée)',
          pret: saisie.full,
          action: saisie.full ? saisie.submit : null,
        }
      : !finished && reclamation.etat === 'possible'
        ? { lib: 'Réclamer', sous: 'la manche (billet)', pret: true, action: () => void claimRound() }
        : finished && revoir && game.canReady
        ? { lib: 'Manche suivante', sous: 'quand vous avez lu les codes', pret: true, action: () => void ready() }
        : { lib: 'Composter', sous: 'la rangée (Entrée)', pret: false, action: null };

  const [clac, setClac] = useState(0);
  const poinconner = () => {
    if (poincon.action === null) return;
    setClac((n) => n + 1);
    poincon.action();
  };

  const reserveActive = composing || live;

  return (
    <>
      <Wagon roule cache={surcouche} label="La table du wagon-restaurant">
        <p className="tag tag--moi">
          Vous cherchez le code de <b>{foeName}</b>
          <Deadline
            deadline={deadlineForSeat(room, me)}
            durationMs={room.deadlineDurationMs}
            offset={clockOffset}
            accent="#7a2a1f"
            label={reclamation.etat === 'contre-moi' ? `${foeName} attend votre proposition` : 'Votre temps de réflexion'}
            compact
          />
            {myOutcome !== null && (
            <span className={`issue issue--moi issue--${myOutcome}`} role="status">
              {myOutcome === 'cracked'
                ? `Code cassé en ${String(mine.length)} essai${mine.length > 1 ? 's' : ''}`
                : 'Plus de place au plateau'}
            </span>
          )}
        </p>
        <Plateau
          qui="moi"
          label={`Votre plateau : vous cherchez le code de ${foeName}`}
          attempts={mine}
          allowed={allowedMoi}
          options={options}
          mesures={mMoi}
          latestIndex={shot !== null && shot.seat === me ? shot.index : null}
          crackedIndex={myOutcome === 'cracked' ? mine.length - 1 : null}
          saisie={live ? saisie : undefined}
          logement={{
            code: voletOuvert ? foeCode : null,
            volet: { texte: `CODE DE ${foeName.toUpperCase().slice(0, 12)}`, ouvert: voletOuvert },
            legende: legendeMoi,
          }}
          style={{ left: PLATEAU_MOI.x, top: PLATEAU_MOI.y }}
        />

        <p className="tag tag--lui">
          <b>{foeName}</b> cherche votre code ({theirs.length} essai{theirs.length > 1 ? 's' : ''})
          <Deadline
            deadline={deadlineForSeat(room, foe)}
            durationMs={room.deadlineDurationMs}
            offset={clockOffset}
            accent="#7a2a1f"
            label={reclamation.etat === 'en-cours' ? `Temps laissé à ${foeName} pour proposer` : `Temps de ${foeName}`}
            compact
          />
            {foeOutcome !== null && (
            <span className={`issue issue--lui issue--${foeOutcome}`} role="status">
              {foeOutcome === 'cracked' ? `${foeName} a percé votre code` : `${foeName} n’a plus d’essais`}
            </span>
          )}
        </p>
        <Plateau
          qui="lui"
          label={`Le plateau de ${foeName} : il cherche votre code`}
          attempts={theirs}
          allowed={allowedLui}
          options={options}
          mesures={mLui}
          latestIndex={shot !== null && shot.seat === foe ? shot.index : null}
          crackedIndex={foeOutcome === 'cracked' ? theirs.length - 1 : null}
          logement={{
            code: myCode,
            saisie: composing ? saisie : undefined,
            legende: legendeLui,
          }}
          style={{ left: PLATEAU_LUI.x, top: PLATEAU_LUI.y }}
        />

        <Reserve
          couleurs={options.couleurs}
          actif={reserveActive}
          picked={saisie.picked}
          spent={saisie.spent}
          onPick={saisie.place}
        />
        <div className="gestes">
          {composing ? (
            <>
              <button type="button" className="bouton-nappe" onClick={saisie.shuffle}>
                Au hasard
              </button>
              <button type="button" className="bouton-nappe" onClick={saisie.clear} disabled={saisie.cursor === 0}>
                Tout retirer
              </button>
            </>
          ) : (
            <button
              type="button"
              className="bouton-nappe"
              onClick={saisie.erase}
              disabled={!live || saisie.cursor === 0}
              title="Retirer la dernière fiche (Retour arrière)"
            >
              Retirer
            </button>
          )}
        </div>

        <Chevalet room={room} game={game} myName={myName} foeName={foeName} />
        {!finished && (reclamation.etat === 'possible' || reclamation.etat === 'en-cours' || reclamation.etat === 'contre-moi') ? (
          <BilletReclamation reclamation={reclamation} foeName={foeName} offset={clockOffset} />
        ) : (
          <p className="consigne" role="status" aria-live="polite">
            <Consigne task={task} game={game} foeName={foeName} full={saisie.full} manque={saisie.draft.filter((s) => s === null).length} />
            {!finished && reclamation.etat === 'bientot' && (
              <Bientot at={reclamation.at} offset={clockOffset} foeName={foeName} />
            )}
          </p>
        )}
        <button
          type="button"
          className={`poincon${poincon.pret ? ' poincon--pret' : ''}`}
          disabled={poincon.action === null}
          onClick={poinconner}
          aria-label={`${poincon.lib} ${poincon.sous}`}
        >
          <span className="poincon-corps" key={clac} data-clac={clac > 0 ? 'oui' : undefined} />
          <span className="poincon-lib">{poincon.lib}</span>
          <span className="poincon-sous">{poincon.sous}</span>
          <span className="poincon-dent" aria-hidden="true" />
        </button>

        <Carnet
          className="table-carnet"
          actions={game.phase === 'match-over' ? undefined : <Abandon />}
        />
        {finished && revoir && showRoundOver && (
          <button type="button" className="plaque plaque--arrivees" onClick={() => setRevoir(false)}>
            Tableau des arrivées
          </button>
        )}
      </Wagon>

      {finished && (momentEnCours || (showRoundOver && !revoir)) && (
        <Arrivees
          room={room}
          game={game}
          syncing={syncing}
          playerId={playerId}
          joue={momentEnCours}
          tableau={tableau}
          onFermer={() => setRevoir(true)}
        />
      )}
    </>
  );
}

/** La réserve de fiches, sur son présentoir : nom, forme et touche. */
function Reserve({
  couleurs,
  actif,
  picked,
  spent,
  onPick,
}: {
  couleurs: number;
  actif: boolean;
  picked: number | null;
  spent: readonly number[];
  onPick: (colour: number) => void;
}): JSX.Element {
  return (
    <div className="reserve" role="group" aria-label="Les fiches de couleur" style={{ '--n': couleurs } as CSSProperties}>
      {Array.from({ length: couleurs }, (_, c) => {
        const k = colourOf(c);
        const used = spent.includes(c);
        return (
          <button
            key={c}
            type="button"
            className={`choix${picked === c ? ' choix--retenu' : ''}`}
            onClick={() => onPick(c)}
            disabled={!actif || used}
            aria-pressed={picked === c}
            aria-label={`${colourLabel(c)} (touche ${k.key})${used ? ', déjà posée' : ''}`}
            title={`${k.name} (${k.key})`}
          >
            <Fiche colour={c} label="" />
            <span className="choix-nom">{k.name}</span>
            <kbd>{k.key}</kbd>
          </button>
        );
      })}
    </div>
  );
}

/** Le chevalet de la table : le score, la manche, ce qu'il faut pour gagner. */
function Chevalet({
  room,
  game,
  myName,
  foeName,
}: {
  room: RoomView;
  game: GameView;
  myName: string;
  foeName: string;
}): JSX.Element {
  const me = game.seat;
  const foe = opponentOf(me);
  const alterne = game.options.mode === 'alterne';
  return (
    <div className="chevalet" role="group" aria-label="Le score">
      <div className="chevalet-t">TABLE {room.code}, RÉSERVÉE</div>
      <div className="chevalet-sc">
        <span title={myName}>Vous</span>
        <b aria-label={`${String(game.scores[me] ?? 0)} à ${String(game.scores[foe] ?? 0)}`}>
          {game.scores[me] ?? 0}–{game.scores[foe] ?? 0}
        </b>
        <span title={foeName}>{foeName}</span>
      </div>
      <div className="chevalet-m">
        Manche {game.round}
        {alterne ? `, temps ${String(game.leg + 1)} sur 2` : `, match en ${String(game.options.manches)}`}
      </div>
      <div className="chevalet-m chevalet-m--petit">
        {game.target} manche{game.target > 1 ? 's' : ''} pour emporter le match
      </div>
    </div>
  );
}

/** Ce que la table attend de vous, en une phrase. */
function Consigne({
  task,
  game,
  foeName,
  full,
  manque,
}: {
  task: ReturnType<typeof taskOf>;
  game: GameView;
  foeName: string;
  full: boolean;
  manque: number;
}): JSX.Element {
  const n = game.options.colonnes;
  if (task === 'compose') {
    return full ? (
      <>
        Code prêt : <em>scellez-le</em>. Il ne changera plus.
      </>
    ) : (
      <>
        Composez votre code secret : <em>{manque} fiche{manque > 1 ? 's' : ''}</em> à poser.
      </>
    );
  }
  if (task === 'guess') {
    if (full) {
      return (
        <>
          Rangée prête : <em>compostez-la</em>.
        </>
      );
    }
    return manque === n ? (
      <>
        À vous : posez <em>{n} fiches</em> (touches 1 à {game.options.couleurs}).
      </>
    ) : (
      <>
        Complétez la rangée : <em>encore {manque}</em>.
      </>
    );
  }
  if (task === 'ready') return <>Manche terminée. Enchaînez quand vous avez lu les codes.</>;
  if (task === 'over') return <>Le match est joué.</>;
  if (game.phase === 'composing') {
    return game.coders.includes(game.seat) ? (
      <>Code scellé. {foeName} compose le sien…</>
    ) : (
      <>{foeName} compose le code que vous chercherez.</>
    );
  }
  if (game.phase !== 'guessing') return <>En attente de {foeName}…</>;
  if (!game.decoders.includes(game.seat)) return <>{foeName} cherche votre code. Vous chercherez le sien au temps 2.</>;
  const outcome = outcomeOf(game, game.seat);
  if (outcome === 'cracked') return <>Code cassé. {foeName} joue encore.</>;
  if (outcome === 'exhausted') return <>Plus de place au plateau. {foeName} cherche encore.</>;
  return <>{foeName} cherche encore.</>;
}

/** On attend un adversaire muet : le billet de réclamation viendra. */
function Bientot({ at, offset, foeName }: { at: number; offset: number | null; foeName: string }): JSX.Element {
  const reste = useRemaining(at, offset);
  return (
    <small className="consigne-sous">
      {foeName} ne propose plus ? Vous pourrez réclamer la manche dans {formatCountdown(reste)}.
    </small>
  );
}

/** L'abandon, dans le carnet : il demande une confirmation (R140). */
function Abandon(): JSX.Element {
  const [demande, setDemande] = useState(false);
  if (!demande) {
    return (
      <button type="button" className="carnet-action" onClick={() => setDemande(true)}>
        Abandonner le match
      </button>
    );
  }
  return (
    <span className="carnet-confirme">
      Abandonner le match ?
      <button type="button" className="carnet-action carnet-action--danger" onClick={() => void resign()}>
        Oui, abandonner
      </button>
      <button type="button" className="carnet-action" onClick={() => setDemande(false)}>
        Non
      </button>
    </span>
  );
}
