/**
 * L'écran de jeu : deux pistes de décryptage, côte à côte.
 *
 * Toute la tension du mode simultané tient dans cette disposition — on voit ses
 * propres lignes **et** celles que l'adversaire pose sur son propre code, au
 * même moment (R105, D14). En mode alterné, la même disposition sert : la piste
 * inactive attend son temps, et l'on voit d'avance le score à battre (R86).
 *
 * Ce qui est jouable vient toujours de `game` — la vérité du serveur. Ce qui
 * est *dessiné* vient de `shown`, que la file d'affichage fait avancer
 * battement par battement : sans cette distinction, le verdict d'une
 * proposition apparaîtrait avant la proposition elle-même.
 *
 * Ce que cet écran ne fait pas : les avis, les bannières d'annonce, la bannière
 * de liaison perdue et le retour au hub appartiennent à `App.tsx` et sont posés
 * par-dessus. On ne les redessine pas.
 */

import { AnimatePresence, motion } from 'motion/react';
import { useState, type ReactNode } from 'react';

import { BoutonSon } from '@tombp/arcade';

import { opponentOf, type GameView, type RoomView } from '@mastommind/engine';

import { colourLabel, prefersReducedMotion, SPRING } from '../anim/tokens.js';
import { CodeComposer } from '../components/CodeComposer.js';
import { ColourChip } from '../components/ColourChip.js';
import { Deadline } from '../components/Deadline.js';
import { BandeauReclamation } from '../components/Reclamation.js';
import { useReclamation } from '../lib/reclamation.js';
import { GuessComposer, GuessGrid } from '../components/GuessGrid.js';
import { RoundOver } from '../components/RoundOver.js';
import { Scoreboard } from '../components/Scoreboard.js';
import { guess, resign, submitCode } from '../lib/actions.js';
import { otherTrackHasActivity, outcomeOf, seatAccent, taskOf, type Task } from '../lib/duel.js';
import { codeTireAuHasard, deadlineForSeat, nameAtSeat, useStore, visibleAttempts } from '../lib/store.js';
import { useCompact, useTabbedTracks } from '../lib/viewport.js';
import { useTelephone } from '../lib/telephone.js';
import { TablePoche } from '../poche/TablePoche.js';
import { useTrain } from '../train/geometrie.js';
import { TableTrain } from '../train/TableTrain.js';

export function Duel({ room }: { room: RoomView }) {
  const train = useTrain();
  const telephone = useTelephone();
  const game = useStore((state) => state.game);
  if (telephone && game !== null) return <TablePoche room={room} game={game} />;
  if (train && game !== null) return <TableTrain room={room} game={game} />;
  return <DuelSouple room={room} />;
}

/** Le duel en disposition souple : téléphone, petite fenêtre. */
function DuelSouple({ room }: { room: RoomView }) {
  const game = useStore((state) => state.game);
  const shown = useStore((state) => state.shown);
  const beat = useStore((state) => state.beat);
  const syncing = useStore((state) => state.syncing);
  const playerId = useStore((state) => state.playerId);
  const clockOffset = useStore((state) => state.clockOffset);
  const [confirmResign, setConfirmResign] = useState(false);
  // Étroit : la ligne de saisie descend dans la barre du bas (voir viewport.ts).
  const compact = useCompact();
  // Plus étroit encore : les deux pistes ne tiennent plus côte à côte.
  const enOnglets = useTabbedTracks();
  // Réclamer la manche (R73 bis, R81 bis) : avant le retour anticipé, c'est un hook.
  const reclamation = useReclamation(room, game?.seat ?? 0, clockOffset);

  // La table peut être « en partie » une fraction de seconde avant que la vue
  // n'arrive : on ne montre pas une grille vide, on dit qu'on attend.
  if (game === null) {
    return (
      <div className="mm-deck grid min-h-full place-items-center p-6">
        <p className="hud anim-pulse rounded-2xl px-4 py-3">Ouverture de la partie…</p>
      </div>
    );
  }

  const me = game.seat;
  const foe = opponentOf(me);
  const myName = nameAtSeat(room, me);
  const foeName = nameAtSeat(room, foe);
  const task = taskOf(game);

  // On ne dessine JAMAIS l'historique complet : `shown` dit jusqu'où l'écran a
  // le droit de lire la vérité du serveur.
  const mine = visibleAttempts(game.myAttempts, shown[me] ?? 0);
  const theirs = visibleAttempts(game.attemptsOnMyCode, shown[foe] ?? 0);

  const shot = beat?.event.type === 'guess-made' ? beat.event : null;
  const cracked = beat?.event.type === 'code-cracked' ? beat.event : null;

  /**
   * Le tableau de fin n'a le droit d'apparaître qu'une fois la scène jouée.
   *
   * `game.phase` bascule dès l'arrivée de la charge utile, alors que les
   * battements — la dernière proposition, le code cassé — sont encore à jouer.
   * Le panneau attendrait sinon derrière lui-même : on le retient tant que la
   * file n'a pas rendu la main, sauf si le battement en scène est justement
   * celui qui clôt.
   */
  const closing = beat?.event.type === 'round-over' || beat?.event.type === 'match-over';
  const finished = game.phase === 'round-over' || game.phase === 'match-over';
  const showRoundOver = finished && (!syncing || closing === true);

  const myDeadline = deadlineForSeat(room, me);
  const foeDeadline = deadlineForSeat(room, foe);

  // On ne propose que pendant la recherche. Sans ce garde, la ligne de saisie
  // resterait ouverte sur une manche déjà jouée : un bouton qui ne peut plus
  // rien faire est pire qu'un bouton absent.
  // En alterné, un seul siège cherche par temps (R81) : l'autre n'a pas de
  // ligne de saisie du tout, plutôt qu'une ligne qui refuserait de partir.
  const hunting = game.phase === 'guessing' && game.decoders.includes(me);
  const myOutcome = outcomeOf(game, me);
  // Mon propre code m'est visible dès que je l'ai soumis (R104).
  const myCode = game.codes[me] ?? null;

  // La saisie sort de la grille dès que l'écran est étroit. Elle n'existe que
  // si l'on cherche vraiment : une barre vide ne prend pas de place au pouce.
  const composerInBar = compact && hunting;

  return (
    /*
     * Trois bandes fixes, et une seule qui défile.
     *
     * L'en-tête (le score, l'abandon, la consigne) et la barre de saisie sont
     * ancrées ; entre les deux, les pistes de décryptage défilent. Avant, la
     * page entière défilait sur mille trois cents pixels : la réserve de
     * couleurs, prisonnière de la ligne vivante, descendait d'un cran à chaque
     * essai et finissait hors de vue. On proposait alors sans voir la grille,
     * ce qui est exactement ce qu'un jeu de déduction ne peut pas se permettre.
     */
    <div className="mm-deck flex h-full min-h-0 flex-col">
      <main className="mm-marge-cotes mx-auto flex min-h-0 w-[min(72rem,100%)] flex-1 flex-col gap-3 pt-3 sm:pt-5">
        <div className="flex shrink-0 flex-wrap items-start gap-3">
          <div className="min-w-[16rem] flex-1">
            <Scoreboard room={room} game={game} />
          </div>
          {/* En haut à droite, à côté de l'abandon : c'est le seul coin de
              l'écran de jeu qui ne soit pas sur le trajet du pouce. */}
          <BoutonSon />
          <ResignButton
            asked={confirmResign}
            onAsk={() => setConfirmResign(true)}
            onCancel={() => setConfirmResign(false)}
            onConfirm={() => {
              setConfirmResign(false);
              void resign();
            }}
            hidden={game.phase === 'match-over'}
          />
        </div>

        <div className="flex shrink-0 flex-col gap-2">
          <TaskStrip task={task} game={game} foeName={foeName} />
          {!finished && <BandeauReclamation reclamation={reclamation} foeName={foeName} offset={clockOffset} />}
        </div>

        <div className="mm-defile min-h-0 flex-1 overflow-y-auto pb-3">
        {game.phase === 'composing' ? (
          <ComposingStage
            game={game}
            room={room}
            syncing={syncing}
            myName={myName}
            foeName={foeName}
            myDeadline={myDeadline}
            foeDeadline={foeDeadline}
            offset={clockOffset}
          />
        ) : (
          // Deux colonnes dès 768 px et non 1024 : une tablette en portrait et
          // un téléphone couché ont tous deux la largeur de poser les deux
          // pistes côte à côte, et c'est là que se joue la tension du mode
          // simultané — voir l'en-tête de ce fichier.
          <PistesOuOnglets
            enOnglets={enOnglets}
            adversaireActif={otherTrackHasActivity({ lastEventSeat: shot?.seat ?? null }, me)}
            foeName={foeName}
            mienne={
            <GuessGrid
              seat={me}
              title={`Vous cherchez le code de ${foeName}`}
              subtitle={
                game.phase !== 'guessing'
                  ? 'Manche terminée'
                  : game.canGuess
                    ? 'À vous de proposer'
                    : myOutcome === 'cracked'
                      ? 'Vous avez cassé le code'
                      : myOutcome === 'exhausted'
                        ? 'Vous n’avez plus d’essais'
                        : 'Vous ne cherchez pas ce temps-ci'
              }
              attempts={mine}
              allowed={game.attemptsAllowed[me] ?? game.options.essais}
              options={game.options}
              latestIndex={shot !== null && shot.seat === me ? shot.index : null}
              outcome={myOutcome}
              input={
                hunting
                  ? {
                      disabled: !game.canGuess || syncing,
                      onSubmit: (values) => void guess(values),
                    }
                  : undefined
              }
              inputElsewhere={composerInBar}
              aside={
                <Deadline
                  deadline={myDeadline}
                  durationMs={room.deadlineDurationMs}
                  offset={clockOffset}
                  accent={seatAccent(me)}
                  label={reclamation.etat === 'contre-moi' ? `${foeName} attend votre proposition` : 'Votre temps de réflexion'}
                  compact
                />
              }
            />
            }
            sienne={
            <GuessGrid
              seat={foe}
              title={`${foeName} cherche votre code`}
              subtitle="Vous voyez tout : c’est votre code, vous en connaissez déjà la solution"
              attempts={theirs}
              allowed={game.attemptsAllowed[foe] ?? game.options.essais}
              options={game.options}
              latestIndex={shot !== null && shot.seat === foe ? shot.index : null}
              outcome={outcomeOf(game, foe)}
              // En alterné, on peut chercher avant d'avoir composé : il n'y a
              // alors rien à montrer, et une rangée de « ? » ferait croire que
              // notre propre code nous est caché.
              banner={myCode === null ? undefined : <MyCode code={myCode} tire={codeTireAuHasard(room, me)} />}
              aside={
                <Deadline
                  deadline={foeDeadline}
                  durationMs={room.deadlineDurationMs}
                  offset={clockOffset}
                  accent={seatAccent(foe)}
                  label={`Temps de ${foeName}`}
                  compact
                />
              }
            />
            }
          />
        )}
        </div>

        {/* La barre du pouce : elle ne contient que le geste du moment. Elle
            n'existe pas quand il n'y a rien à jouer — une barre vide volerait
            cent pixels à la grille. */}
        {composerInBar && (
          <div className="mm-barre shrink-0">
            <GuessComposer
              index={mine.length}
              options={game.options}
              accent={seatAccent(me)}
              input={{
                disabled: !game.canGuess || syncing,
                onSubmit: (values) => void guess(values),
              }}
            />
          </div>
        )}
      </main>

      {/* La célébration : elle est rejouée à chaque battement, même identique,
          grâce à `beat.id`. C'est l'évènement le plus fort du jeu (R70). */}
      <AnimatePresence>
        {cracked !== null && beat !== null && (
          <Burst key={beat.id} seat={cracked.seat} mine={cracked.seat === me} foeName={foeName} />
        )}
      </AnimatePresence>

      {showRoundOver && (
        <RoundOver room={room} game={game} syncing={syncing} playerId={playerId} />
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* La phase de composition                                             */
/* ------------------------------------------------------------------ */

/**
 * Composer : le sien, et ce que fait l'autre pendant ce temps.
 *
 * En simultané les deux composent en même temps (R65) : voir l'adversaire
 * sceller son code est ce qui met la pression. En alterné, un seul compose
 * (R78), et l'autre doit comprendre pourquoi il n'a rien à faire.
 */
function ComposingStage({
  game,
  room,
  syncing,
  myName,
  foeName,
  myDeadline,
  foeDeadline,
  offset,
}: {
  game: GameView;
  room: RoomView;
  syncing: boolean;
  myName: string;
  foeName: string;
  myDeadline: number | null;
  foeDeadline: number | null;
  offset: number | null;
}) {
  const me = game.seat;
  const foe = opponentOf(me);
  const myCode = game.codes[me] ?? null;

  return (
    <div className="flex flex-col items-center gap-4">
      {game.canSubmitCode ? (
        <CodeComposer
          options={game.options}
          disabled={!game.canSubmitCode || syncing}
          onSubmit={(code) => void submitCode(code)}
        />
      ) : (
        <motion.section
          initial={{ y: 14, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={SPRING.panel}
          className="mm-glass flex w-[min(38rem,100%)] flex-col items-center gap-4 rounded-[26px] p-6"
        >
          <span className="hud">
            {myCode === null ? `${foeName} compose son code` : 'Votre code est scellé'}
          </span>
          {myCode === null ? (
            <p className="text-center text-sm" style={{ color: 'var(--ink-mid)' }}>
              Vous ne composez pas ce temps-ci : vous chercherez le code de {foeName}.
            </p>
          ) : (
            <>
              <div className="flex flex-wrap justify-center gap-2">
                {myCode.map((colour, column) => (
                  <ColourChip key={column} colour={colour} size="lg" showName />
                ))}
              </div>
              <p className="text-center text-sm" style={{ color: 'var(--ink-mid)' }}>
                Il ne changera plus. {foeName} le cherche à partir de maintenant.
              </p>
            </>
          )}
        </motion.section>
      )}

      <div className="grid w-[min(38rem,100%)] gap-3 sm:grid-cols-2">
        <ComposeStatus
          name={`${myName} (vous)`}
          seat={me}
          tire={codeTireAuHasard(room, me)}
          sealed={game.submitted[me] ?? false}
          expected={game.coders.includes(me)}
          deadline={myDeadline}
          durationMs={room.deadlineDurationMs}
          offset={offset}
          colonnes={game.options.colonnes}
          reveal={game.codes[me] ?? null}
        />
        <ComposeStatus
          name={foeName}
          seat={foe}
          tire={codeTireAuHasard(room, foe)}
          sealed={game.submitted[foe] ?? false}
          expected={game.coders.includes(foe)}
          deadline={foeDeadline}
          durationMs={room.deadlineDurationMs}
          offset={offset}
          colonnes={game.options.colonnes}
          reveal={null}
        />
      </div>
    </div>
  );
}

/**
 * Où en est un composeur.
 *
 * Le code de l'adversaire n'est **jamais** dessiné à partir d'une couleur tant
 * qu'il n'est pas révélé (R98, R124) : on montre des logements scellés, ce qui
 * dit « c'est fait » sans rien laisser fuiter.
 */
function ComposeStatus({
  name,
  seat,
  sealed,
  expected,
  deadline,
  durationMs,
  offset,
  colonnes,
  reveal,
  tire = false,
}: {
  name: string;
  seat: number;
  sealed: boolean;
  /** Le serveur a tiré ce code au hasard, faute de composition à temps (R54 bis). */
  tire?: boolean;
  /** Ce siège doit-il composer pendant ce temps (R78) ? */
  expected: boolean;
  deadline: number | null;
  durationMs: number | null;
  offset: number | null;
  colonnes: number;
  /** Code à montrer en clair — le sien, et rien d'autre. */
  reveal: number[] | null;
}) {
  const accent = seatAccent(seat);
  const columns = Array.from({ length: colonnes }, (_, column) => column);

  return (
    <motion.div
      layout
      transition={SPRING.badge}
      className="mm-inset flex flex-col gap-2 p-3"
      style={{ boxShadow: `var(--carve), inset 0 0 0 1px ${sealed ? accent : 'var(--line-soft)'}` }}
    >
      <div className="flex items-baseline justify-between gap-2">
        <span className="hud truncate" style={{ color: accent }}>
          {name}
        </span>
        <span
          className="font-mono text-[11px] font-bold"
          style={{ color: sealed ? 'var(--good)' : 'var(--ink-lo)' }}
        >
          {!expected && !sealed ? 'ne compose pas' : sealed ? (tire ? 'tiré au hasard ✓' : 'scellé ✓') : 'compose…'}
        </span>
      </div>

      <div className="flex flex-wrap gap-1">
        {columns.map((column) => (
          <ColourChip
            key={column}
            colour={reveal?.[column] ?? null}
            masked={sealed && reveal === null}
            size="sm"
          />
        ))}
      </div>

      {expected && !sealed && (
        <Deadline
          deadline={deadline}
          durationMs={durationMs}
          offset={offset}
          accent={accent}
          label="Temps pour composer"
        />
      )}
    </motion.div>
  );
}

/* ------------------------------------------------------------------ */
/* Habillage                                                           */
/* ------------------------------------------------------------------ */

/** Ce que l'écran attend de vous, en une ligne, toujours au même endroit. */
function TaskStrip({ task, game, foeName }: { task: Task; game: GameView; foeName: string }) {
  const text: Record<Task, string> = {
    compose: 'Composez le code que votre adversaire devra retrouver.',
    guess: 'À vous : posez une proposition, les indices diront combien — jamais où.',
    ready: 'Manche terminée. Enchaînez quand vous avez lu les codes.',
    // « Attendre » recouvre trois situations très différentes : ne pas les
    // distinguer laisserait croire à un tour perdu.
    wait: waitingText(game, foeName),
    over: 'Le match est joué.',
  };
  const live = task === 'compose' || task === 'guess';

  return (
    <motion.p
      key={task}
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={SPRING.badge}
      className="rounded-xl px-3 py-2 text-center text-sm"
      style={{
        color: live ? 'var(--ink-hi)' : 'var(--ink-lo)',
        background: live ? 'var(--neon-soft)' : 'rgb(8 10 13 / 0.4)',
        boxShadow: live ? 'inset 0 0 0 1px var(--neon-line)' : 'inset 0 0 0 1px var(--line-soft)',
      }}
      role="status"
    >
      {text[task]}
    </motion.p>
  );
}

/**
 * Pourquoi je n'ai rien à jouer en ce moment.
 *
 * En alterné, ne pas chercher est **normal** : c'est le tour de l'autre, et la
 * main reviendra au temps suivant (R77). Le dire évite de croire à un blocage.
 */
function waitingText(game: GameView, foeName: string): string {
  if (game.phase === 'composing') {
    return game.coders.includes(game.seat)
      ? `Code scellé. En attente de ${foeName}…`
      : `${foeName} compose le code que vous chercherez.`;
  }
  if (game.phase !== 'guessing') return `En attente de ${foeName}…`;
  if (!game.decoders.includes(game.seat)) {
    return `${foeName} cherche votre code. Vous chercherez le sien au temps 2.`;
  }
  const outcome = outcomeOf(game, game.seat);
  if (outcome === 'cracked') return `Vous avez cassé le code. ${foeName} joue encore.`;
  if (outcome === 'exhausted') return `Plus d’essais. ${foeName} joue encore.`;
  return `${foeName} cherche encore.`;
}

/** Le code que l'adversaire cherche : le mien, que je connais déjà. */
function MyCode({ code, tire }: { code: number[]; tire: boolean }) {
  return (
    <div className="mm-inset flex flex-wrap items-center justify-center gap-2 p-2">
      <span className="hud">{tire ? 'Votre code, tiré au hasard par le serveur' : 'Votre code'}</span>
      <span className="flex gap-1">
        {code.map((colour, column) => (
          <ColourChip
            key={column}
            colour={colour}
            size="sm"
            label={`Colonne ${String(column + 1)}, ${colourLabel(colour)}`}
          />
        ))}
      </span>
    </div>
  );
}

/**
 * Les deux pistes : côte à côte, ou en onglets.
 *
 * Au-dessus de 768 px, elles se lisent ensemble — c'est toute la tension du
 * mode simultané, on voit l'adversaire avancer sur son propre code au moment
 * où il avance (R105, D14). En dessous, elles ne tiennent plus : deux pistes
 * empilées donnaient une ligne et demie d'historique chacune, et l'on jouait
 * sans voir le sien, ce qu'un jeu de déduction ne peut pas se permettre.
 *
 * Un onglet cache donc l'autre, et la tension revient par un point : quand
 * l'adversaire vient de proposer et qu'on ne le regarde pas, l'onglet « Lui »
 * s'allume. C'est le minimum honnête — on ne montre pas *ce* qu'il a joué,
 * seulement qu'il a joué, ce que l'écran large montrait déjà.
 */
function PistesOuOnglets({
  enOnglets,
  adversaireActif,
  foeName,
  mienne,
  sienne,
}: {
  enOnglets: boolean;
  adversaireActif: boolean;
  foeName: string;
  mienne: ReactNode;
  sienne: ReactNode;
}) {
  const [onglet, setOnglet] = useState<'moi' | 'lui'>('moi');

  if (!enOnglets) {
    // Deux colonnes dès 768 px et non 1024 : une tablette en portrait et un
    // téléphone couché ont tous deux la largeur de poser les deux pistes côte
    // à côte, et c'est là que se joue la tension du mode simultané.
    return (
      <div className="grid items-start gap-4 md:grid-cols-2">
        {mienne}
        {sienne}
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-col gap-2">
      <div className="mm-seg shrink-0" role="tablist" aria-label="Les deux pistes">
        <button
          type="button"
          role="tab"
          aria-selected={onglet === 'moi'}
          onClick={() => setOnglet('moi')}
          className="mm-seg-item"
        >
          Vous
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={onglet === 'lui'}
          onClick={() => setOnglet('lui')}
          className="mm-seg-item relative"
        >
          {foeName}
          {adversaireActif && onglet !== 'lui' && (
            <span
              aria-hidden="true"
              className="anim-pulse absolute top-1 right-1 size-2 rounded-full"
              style={{ background: 'var(--neon)' }}
            />
          )}
        </button>
      </div>

      <div className="min-h-0">{onglet === 'moi' ? mienne : sienne}</div>
    </div>
  );
}

/**
 * L'abandon.
 *
 * Il a le même effet qu'un délai dépassé (R140) et termine le match : il
 * demande donc une confirmation, et ne ressemble jamais à un bouton de jeu.
 */
function ResignButton({
  asked,
  onAsk,
  onCancel,
  onConfirm,
  hidden,
}: {
  asked: boolean;
  onAsk: () => void;
  onCancel: () => void;
  onConfirm: () => void;
  hidden: boolean;
}) {
  if (hidden) return null;
  if (!asked) {
    return (
      <button type="button" onClick={onAsk} className="mm-ghost min-h-11 shrink-0 px-3 py-2 text-xs">
        Abandonner
      </button>
    );
  }
  return (
    <div className="mm-inset flex shrink-0 items-center gap-2 p-2">
      <span className="text-xs" style={{ color: 'var(--ink-mid)' }}>
        Abandonner le match ?
      </span>
      <button
        type="button"
        onClick={onConfirm}
        className="min-h-11 min-w-11 rounded-lg px-3 py-1.5 text-xs font-bold"
        style={{ background: 'var(--danger)', color: '#1a0303' }}
      >
        Oui
      </button>
      <button type="button" onClick={onCancel} className="mm-ghost min-h-11 min-w-11 px-3 py-1.5 text-xs">
        Non
      </button>
    </div>
  );
}

/**
 * La célébration d'un code cassé.
 *
 * Des anneaux qui s'ouvrent depuis le centre, dans la couleur du siège. Purement
 * décoratif : l'information, elle, est déjà dans la bannière d'annonce et dans
 * la grille. On la supprime donc entièrement quand le système demande moins de
 * mouvement, sans rien perdre.
 */
function Burst({ seat, mine, foeName }: { seat: number; mine: boolean; foeName: string }) {
  if (prefersReducedMotion()) return null;
  // Celui qui vient de perdre ne voit pas la fanfare du gagnant (audit P3-10) :
  // une phrase à la couleur de l'adversaire, sans anneaux.
  if (!mine) {
    return (
      <motion.div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-80 grid place-items-center"
        initial={{ opacity: 0 }}
        animate={{ opacity: [0, 1, 1, 0] }}
        transition={{ duration: 1.2, times: [0, 0.2, 0.75, 1] }}
      >
        <span className="px-4 text-center font-mono text-2xl font-bold sm:text-4xl" style={{ color: seatAccent(seat) }}>
          {foeName.toUpperCase()} A PERCÉ VOTRE CODE
        </span>
      </motion.div>
    );
  }
  const accent = seatAccent(seat);
  const rings = [0, 1, 2];

  return (
    <motion.div
      aria-hidden="true"
      // `overflow-hidden` n'est pas décoratif : les anneaux s'ouvrent jusqu'à
      // 1400 px, et sans découpe ils allongeaient la page de plusieurs centaines
      // de pixels le temps de la célébration. Au téléphone, l'écran se mettait à
      // défiler tout seul au moment le plus important de la manche.
      className="pointer-events-none fixed inset-0 z-80 grid place-items-center overflow-hidden"
      initial={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      {rings.map((ring) => (
        <motion.span
          key={ring}
          className="absolute rounded-full"
          style={{ border: `2px solid ${accent}` }}
          initial={{ width: 40, height: 40, opacity: 0.75 }}
          animate={{ width: 1400, height: 1400, opacity: 0 }}
          transition={{ duration: 1.1, delay: ring * 0.14, ease: 'easeOut' }}
        />
      ))}
      <motion.span
        className="font-mono text-3xl font-bold sm:text-5xl"
        style={{ color: accent, textShadow: `0 0 40px ${accent}` }}
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: [0.6, 1.12, 1], opacity: [0, 1, 0] }}
        transition={{ duration: 1.2, times: [0, 0.25, 1] }}
      >
        CODE CASSÉ
      </motion.span>
    </motion.div>
  );
}
