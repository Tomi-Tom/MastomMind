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

import { useCallback, useEffect, useState, type CSSProperties, type JSX, type ReactNode } from 'react';

import { opponentOf, type GameView, type RoomView } from '@mastommind/engine';

import { colourLabel, colourOf } from '../anim/tokens.js';
import { Deadline } from '../components/Deadline.js';
import { claimRound, guess, ready, resign, submitCode } from '../lib/actions.js';
import { formatCountdown, useRemaining } from '../lib/clock.js';
import { outcomeOf, taskOf } from '../lib/duel.js';
import { useReclamation } from '../lib/reclamation.js';
import { codeTireAuHasard, deadlineForSeat, nameAtSeat, useStore, visibleAttempts } from '../lib/store.js';
import { Arrivees } from './Arrivees.js';
import { BilletReclamation } from './Billet.js';
import { Carnet } from './Carnet.js';
import { Fiche } from './Fiche.js';
import { mesures, PLATEAU_LUI_X, PLATEAU_MOI_X, PLATEAU_Y } from './geometrie.js';
import { Plateau } from './Plateau.js';
import { useMoment } from './useMoment.js';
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

  const cleManche = `${String(game.round)}`;
  const { enCours: momentEnCours } = useMoment(beat, finished, game.round);
  const [revoir, setRevoir] = useState(false);

  // Nouvelle manche : « revoir la table » repart à zéro.
  useEffect(() => {
    if (!finished) setRevoir(false);
  }, [finished]);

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
  const mLui = mesures(allowedLui, options.colonnes);
  // Le milieu de table prend ce que les deux plateaux laissent.
  const milieu = {
    left: PLATEAU_MOI_X + mMoi.largeur + 24,
    right: 1920 - PLATEAU_LUI_X + mLui.largeur + 24,
    top: PLATEAU_Y,
  };
  const live = hunting && myOutcome === null && mine.length < allowedMoi && !composing;
  const voletOuvert = foeCode !== null && !syncing;
  const foeSealed = game.submitted[foe] ?? false;

  // Code tiré par le serveur (R54 bis) : `autoCoded` est indexé par siège, et
  // reste vrai pour qui recharge la page.
  const monCodeTire = codeTireAuHasard(room, me);
  const sonCodeTire = codeTireAuHasard(room, foe);
  const etatMoi =
    game.phase === 'composing'
      ? game.coders.includes(foe)
        ? foeSealed
          ? sonCodeTire
            ? 'Son code a été tiré au hasard'
            : 'Son code est scellé'
          : 'Son code se compose…'
        : 'Son code est déjà prêt'
      : voletOuvert
        ? 'Son code, enfin révélé'
        : live
          ? `Essai ${String(mine.length + 1)} sur ${String(allowedMoi)}`
          : `${essaisJoues(mine.length)} sur ${String(allowedMoi)}`;

  const etatLui = composing
    ? 'Posez vos fiches ci-dessous'
    : myCode === null
      ? 'Vous ne composez pas cette fois'
      : game.phase === 'composing'
        ? monCodeTire
          ? 'Temps écoulé : tiré au hasard'
          : 'Votre code est scellé'
        : `${essaisJoues(theirs.length)} sur ${String(allowedLui)}`;

  /* ---------------- La poinçonneuse ---------------- */

  const manque = saisie.draft.filter((s) => s === null).length;
  const encore = `encore ${String(manque)} fiche${manque > 1 ? 's' : ''}`;
  const poincon: { lib: string; sous: string; pret: boolean; action: (() => void) | null } = composing
    ? {
        lib: 'Sceller',
        sous: saisie.full ? 'votre code (Entrée)' : encore,
        pret: saisie.full && !syncing,
        action: saisie.full ? saisie.submit : null,
      }
    : live
      ? {
          lib: saisie.armed ? 'Envoi…' : 'Composter',
          sous: saisie.full ? 'la rangée (Entrée)' : encore,
          pret: saisie.full,
          action: saisie.full ? saisie.submit : null,
        }
      : !finished && reclamation.etat === 'possible'
        ? { lib: 'Réclamer', sous: 'la manche (billet)', pret: true, action: () => void claimRound() }
        : finished && revoir && game.canReady
          ? { lib: 'Manche suivante', sous: '', pret: true, action: () => void ready() }
          : { lib: 'Composter', sous: finished ? 'manche terminée' : `c’est à ${foeName}`, pret: false, action: null };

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
        <Plateau
          qui="moi"
          label={`Votre plateau : vous cherchez le code de ${foeName}`}
          titre={
            <>
              Vous cherchez le code de <b>{foeName}</b>
            </>
          }
          etat={
            <>
              {myOutcome === null ? (
                <span>{etatMoi}</span>
              ) : (
                <span className={`issue issue--${myOutcome}`} role="status">
                  {myOutcome === 'cracked' ? `Code cassé en ${essais(mine.length)}` : 'Plus d’essais'}
                </span>
              )}
              <Deadline
                deadline={deadlineForSeat(room, me)}
                durationMs={room.deadlineDurationMs}
                offset={clockOffset}
                accent="#ffd79a"
                label={reclamation.etat === 'contre-moi' ? `${foeName} attend votre proposition` : 'Votre temps de réflexion'}
                compact
              />
            </>
          }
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
          }}
          style={{ left: PLATEAU_MOI_X, top: PLATEAU_Y }}
        />

        <Plateau
          qui="lui"
          label={`Le plateau de ${foeName} : il cherche votre code`}
          titre={
            <>
              <b>{foeName}</b> cherche votre code
            </>
          }
          etat={
            <>
              {foeOutcome === null ? (
                <span>{etatLui}</span>
              ) : (
                <span className={`issue issue--${foeOutcome}`} role="status">
                  {foeOutcome === 'cracked' ? `Votre code percé en ${essais(theirs.length)}` : 'Plus d’essais'}
                </span>
              )}
              <Deadline
                deadline={deadlineForSeat(room, foe)}
                durationMs={room.deadlineDurationMs}
                offset={clockOffset}
                accent="#ffd79a"
                label={reclamation.etat === 'en-cours' ? `Temps laissé à ${foeName} pour proposer` : `Temps de ${foeName}`}
                compact
              />
            </>
          }
          attempts={theirs}
          allowed={allowedLui}
          options={options}
          mesures={mLui}
          latestIndex={shot !== null && shot.seat === foe ? shot.index : null}
          crackedIndex={foeOutcome === 'cracked' ? theirs.length - 1 : null}
          logement={{ code: myCode, saisie: composing ? saisie : undefined }}
          style={{ right: 1920 - PLATEAU_LUI_X, top: PLATEAU_Y }}
        />

        <Reserve
          couleurs={options.couleurs}
          actif={reserveActive}
          picked={saisie.picked}
          spent={saisie.spent}
          onPick={saisie.place}
        />

        <div className="milieu" style={milieu}>
          <Chevalet room={room} game={game} myName={myName} foeName={foeName} />
          {!finished && (reclamation.etat === 'possible' || reclamation.etat === 'en-cours' || reclamation.etat === 'contre-moi') ? (
            <BilletReclamation reclamation={reclamation} foeName={foeName} offset={clockOffset} />
          ) : (
            <Consigne task={task} game={game} foeName={foeName} full={saisie.full} manque={manque}>
              {live && (
                <p className="consigne-reste">
                  {mine.length + 1 === allowedMoi ? (
                    <b>Dernier essai !</b>
                  ) : (
                    <>
                      Il vous reste <b>{essais(allowedMoi - mine.length)}</b>
                    </>
                  )}
                </p>
              )}
              {!finished && reclamation.etat === 'bientot' && (
                <Bientot at={reclamation.at} offset={clockOffset} foeName={foeName} />
              )}
            </Consigne>
          )}
          <div className="gestes">
            {finished && revoir && showRoundOver ? (
              <button type="button" className="bouton-nappe" onClick={() => setRevoir(false)}>
                Tableau des arrivées
              </button>
            ) : composing ? (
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
                Retirer la dernière fiche
              </button>
            )}
          </div>
          <button
            type="button"
            className={`poincon${poincon.pret ? ' poincon--pret' : ''}`}
            disabled={poincon.action === null}
            onClick={poinconner}
            aria-label={`${poincon.lib} ${poincon.sous}`.trim()}
          >
            <span className="poincon-corps" key={clac} data-clac={clac > 0 ? 'oui' : undefined} />
            <span className="poincon-lib">{poincon.lib}</span>
            {poincon.sous !== '' && <span className="poincon-sous">{poincon.sous}</span>}
          </button>
        </div>

        <Carnet
          className="table-carnet"
          actions={game.phase === 'match-over' ? undefined : <Abandon />}
        />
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
            className={`choix${picked === c ? ' choix--retenu' : ''}${used ? ' choix--posee' : ''}`}
            onClick={() => onPick(c)}
            disabled={!actif || used}
            aria-pressed={picked === c}
            aria-label={`${colourLabel(c)} (touche ${k.key})${used ? ', déjà posée' : ''}`}
            title={`${k.name} (${k.key})`}
          >
            <kbd>{k.key}</kbd>
            <Fiche colour={c} label="" />
            <span className="choix-nom">{k.name}</span>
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
      <div className="chevalet-sc">
        <span title={myName}>Vous</span>
        <span title={foeName}>{foeName}</span>
        <b>{game.scores[me] ?? 0}</b>
        <b>{game.scores[foe] ?? 0}</b>
      </div>
      <p className="chevalet-m">
        <b>Manche {game.round}</b>
        {alterne ? `, temps ${String(game.leg + 1)} sur 2` : ''}, {game.target} à gagner
      </p>
      <p className="chevalet-m">Table {room.code}</p>
    </div>
  );
}

function essais(n: number): string {
  return `${String(n)} essai${n > 1 ? 's' : ''}`;
}

function essaisJoues(n: number): string {
  return `${essais(n)} joué${n > 1 ? 's' : ''}`;
}

/** À qui de jouer, et quoi faire : un titre, une phrase. */
function Consigne({
  task,
  game,
  foeName,
  full,
  manque,
  children,
}: {
  task: ReturnType<typeof taskOf>;
  game: GameView;
  foeName: string;
  full: boolean;
  manque: number;
  children?: ReactNode;
}): JSX.Element {
  const [titre, phrase] = dire(task, game, foeName, full, manque);
  const aMoi = task === 'compose' || task === 'guess';
  return (
    <div className={`consigne${aMoi ? ' consigne--moi' : ''}`} role="status" aria-live="polite">
      <b>{titre}</b>
      <p>{phrase}</p>
      {children}
    </div>
  );
}

function dire(
  task: ReturnType<typeof taskOf>,
  game: GameView,
  foeName: string,
  full: boolean,
  manque: number,
): [string, string] {
  const n = game.options.colonnes;
  const encore = `Encore ${String(manque)} fiche${manque > 1 ? 's' : ''} à poser.`;
  if (task === 'compose') {
    if (full) return ['À vous de composer', 'Code prêt : scellez-le. Il ne changera plus.'];
    return ['À vous de composer', manque === n ? `Posez les ${String(n)} fiches de votre code secret.` : encore];
  }
  if (task === 'guess') {
    if (full) return ['À vous de jouer', 'Rangée prête : compostez-la.'];
    return ['À vous de jouer', manque === n ? `Posez ${String(n)} fiches, puis compostez.` : encore];
  }
  if (task === 'ready') return ['Manche terminée', 'Enchaînez quand vous avez lu les codes.'];
  if (task === 'over') return ['Match terminé', 'Le match est joué.'];
  if (game.phase === 'composing') {
    return game.coders.includes(game.seat)
      ? [`Au tour de ${foeName}`, 'Votre code est scellé, le sien se compose encore.']
      : [`Au tour de ${foeName}`, 'Vous chercherez le code qui se compose.'];
  }
  if (game.phase !== 'guessing') return ['Un instant', `En attente de ${foeName}…`];
  if (!game.decoders.includes(game.seat)) {
    return [`Au tour de ${foeName}`, 'Votre code est attaqué. Vous chercherez le sien au temps 2.'];
  }
  const outcome = outcomeOf(game, game.seat);
  if (outcome === 'cracked') return ['Code cassé', `${foeName} joue encore.`];
  if (outcome === 'exhausted') return ['Plus d’essais', `${foeName} cherche encore.`];
  return [`Au tour de ${foeName}`, 'Votre code est attaqué.'];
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
