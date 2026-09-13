/**
 * Une piste de décryptage : tout ce qu'un décodeur a tenté, et ce qu'il tente.
 *
 * L'écran en montre **deux** côte à côte, et c'est là que se joue la tension du
 * mode simultané : on voit ses propres lignes et, en même temps, celles que
 * l'adversaire pose sur son propre code. Les propositions faites sur mon code
 * me sont montrées en entier — j'en connais déjà la solution, la fuite est
 * nulle (R105, D14) — alors que le code que je cherche, lui, reste scellé
 * jusqu'à la fin de la manche (R98).
 *
 * La grille a toujours la hauteur des essais accordés : les lignes encore
 * vides disent combien il en reste, ce qu'un simple compteur ne montre pas.
 *
 * Les lignes affichées viennent de `shown` (via `visibleAttempts`), jamais de
 * `game.myAttempts` en entier : sinon le verdict apparaîtrait avant que la
 * proposition ne se pose.
 */

import { motion } from 'motion/react';
import { useEffect, useRef, useState, type ReactNode } from 'react';

import type { Attempt, RoomOptions } from '@mastommind/engine';

import { colourLabel, SPRING } from '../anim/tokens.js';
import {
  colourFromKey,
  emptyDraft,
  eraseLast,
  isDraftFull,
  isSpent,
  nextSlot,
  placeColour,
  seatAccent,
  setSlot,
  toCode,
  type Draft,
  type Outcome,
} from '../lib/duel.js';
import { ColourChip } from './ColourChip.js';
import { GuessRow } from './GuessRow.js';
import { Palette } from './Palette.js';
import { Ticker } from './Scoreboard.js';

/** Saisie en direct sur cette piste. Absente : la piste est en lecture seule. */
export interface GuessInput {
  /** `!game.canGuess || syncing` : neutralisé, mais toujours visible. */
  disabled: boolean;
  onSubmit: (guess: number[]) => void;
}

export interface GuessGridProps {
  /** Siège du décodeur : il donne l'accent, et rien d'autre. */
  seat: number;
  title: string;
  subtitle: string;
  /** Propositions **visibles**, déjà bornées par `shown`. */
  attempts: readonly Attempt[];
  /** Essais accordés à ce décodeur (R22, R84). */
  allowed: number;
  options: RoomOptions;
  /** Rang de la ligne qui vient d'arriver sur cette piste, `null` sinon. */
  latestIndex?: number | null;
  outcome?: Outcome;
  input?: GuessInput;
  /**
   * La ligne de saisie est ailleurs — dans la barre du bas, au téléphone.
   *
   * La grille garde alors sa place vide en surbrillance : le rang de la
   * proposition à venir reste lisible, et rien ne se déplace quand elle se
   * pose. C'est la seule différence entre les deux dispositions.
   */
  inputElsewhere?: boolean;
  /** Coin haut droit : compte à rebours, état du joueur. */
  aside?: ReactNode;
  /** Bandeau sous l'en-tête : sur la piste adverse, le code qu'il cherche — le mien. */
  banner?: ReactNode;
}

export function GuessGrid({
  seat,
  title,
  subtitle,
  attempts,
  allowed,
  options,
  latestIndex = null,
  outcome = null,
  input,
  inputElsewhere = false,
  aside,
  banner,
}: GuessGridProps) {
  const accent = seatAccent(seat);
  const used = attempts.length;
  const left = Math.max(0, allowed - used);
  // La ligne de saisie prend le rang suivant : elle occupe la place que la
  // proposition va prendre, et rien ne se déplace quand elle se pose.
  const live = input !== undefined && outcome === null && used < allowed;
  const rows = Array.from({ length: allowed }, (_, index) => index);

  return (
    <section
      className="mm-glass flex flex-col gap-3 rounded-[22px] p-4"
      aria-label={title}
      style={{ boxShadow: `var(--lift-2), inset 0 0 0 1px ${outcome === 'cracked' ? 'var(--good)' : 'var(--line-soft)'}` }}
    >
      <header className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col">
          <span className="hud truncate" style={{ color: accent }}>
            {title}
          </span>
          <span className="truncate text-xs" style={{ color: 'var(--ink-lo)' }}>
            {subtitle}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          {aside}
          <div className="flex flex-col items-end">
            <span className="flex items-baseline gap-1">
              <Ticker value={left} className="text-xl font-bold" style={{ color: accent }} />
              <span className="hud">/ {allowed}</span>
            </span>
            <span className="hud">essais restants</span>
          </div>
        </div>
      </header>

      {banner}

      <ol className="flex flex-col gap-1" aria-label={`Propositions de ${title}`}>
        {rows.map((index) => {
          const attempt = attempts[index];
          if (attempt !== undefined) {
            return (
              <GuessRow
                key={index}
                attempt={attempt}
                index={index}
                colonnes={options.colonnes}
                latest={index === latestIndex}
                accent={accent}
                cracked={outcome === 'cracked' && index === used - 1}
              />
            );
          }
          if (live && index === used && input !== undefined) {
            if (inputElsewhere) {
              return (
                <GhostRow key={index} index={index} colonnes={options.colonnes} awaiting accent={accent} />
              );
            }
            return (
              <li key="live">
                <GuessComposer index={index} options={options} accent={accent} input={input} />
              </li>
            );
          }
          return <GhostRow key={index} index={index} colonnes={options.colonnes} />;
        })}
      </ol>

      {/* Le rappel du clavier ne parle qu'à qui en a un : au doigt, il occupe
          une ligne pour rien. */}
      {live && input !== undefined && !inputElsewhere && (
        <p className="hidden text-center text-[11px] lg:block" style={{ color: 'var(--ink-lo)' }}>
          <b>1</b>–<b>{options.couleurs}</b> posent, <b>Retour arrière</b> efface,{' '}
          <b>Entrée</b> propose.
        </p>
      )}

      {outcome !== null && (
        <motion.p
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={SPRING.badge}
          className="rounded-xl px-3 py-2 text-center font-mono text-xs font-bold"
          style={{
            color: outcome === 'cracked' ? 'var(--good)' : 'var(--danger)',
            background: outcome === 'cracked' ? 'rgb(62 240 154 / 0.10)' : 'rgb(255 93 93 / 0.10)',
          }}
        >
          {outcome === 'cracked'
            ? `Code cassé en ${String(used)} essai${used > 1 ? 's' : ''}`
            : 'Essais épuisés — le code lui restera inconnu'}
        </motion.p>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* La ligne en cours de saisie                                         */
/* ------------------------------------------------------------------ */

/**
 * La proposition qu'on est en train de bâtir.
 *
 * Sur écran large, elle vit exactement là où elle se posera : c'est ce qui
 * donne l'impression d'écrire dans la grille plutôt que dans un formulaire.
 *
 * Au téléphone, elle est **sortie de la grille** et posée dans la barre du bas
 * (voir `Duel.tsx`). La raison est physique : la grille compte jusqu'à douze
 * rangs, la ligne vivante descend d'un cran à chaque essai, et la réserve de
 * couleurs qui la suit finissait au tiers d'une page de treize cents pixels. On
 * proposait donc en aveugle, ou en faisant défiler entre chaque pion. Dans la
 * barre, elle est toujours sous le pouce et la grille reste au-dessus.
 *
 * Exporté pour ça : c'est `Duel` qui décide de l'endroit, pas la grille.
 */
export function GuessComposer({
  index,
  options,
  accent,
  input,
}: {
  index: number;
  options: RoomOptions;
  accent: string;
  input: GuessInput;
}) {
  const [draft, setDraftState] = useState<Draft>(() => emptyDraft(options.colonnes));
  const [picked, setPicked] = useState<number | null>(null);
  /** Proposition demandée pendant que l'écran rattrapait : elle part au premier jour. */
  const [armed, setArmed] = useState(false);

  /**
   * Miroir synchrone du brouillon.
   *
   * Le dernier pion et Entrée peuvent tomber dans la même tâche : sans cette
   * référence, les deux gestionnaires liraient l'état du rendu précédent et la
   * proposition partirait trouée — ou pas du tout.
   */
  const latest = useRef<Draft>(draft);
  const setDraft = (next: Draft): void => {
    latest.current = next;
    setDraftState(next);
  };

  // La ligne posée est partie : la suivante repart vide. On se cale sur le
  // rang plutôt que sur un rappel de l'appelant — c'est la grille qui avance.
  useEffect(() => {
    setDraft(emptyDraft(options.colonnes));
    setPicked(null);
    setArmed(false);
    // `setDraft` est stable : il n'écrit que dans une référence et un état.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, options.colonnes]);

  const full = isDraftFull(draft);
  const cursor = nextSlot(draft);
  const spent = options.doublons ? [] : draft.filter((slot): slot is number => slot !== null);

  const place = (colour: number) => {
    setPicked(colour);
    setDraft(placeColour(latest.current, colour, options));
  };

  // Sur une ligne pleine, la couleur retenue attend qu'on désigne la colonne à
  // corriger ; sinon, un clic sur un logement le vide.
  const touchSlot = (column: number) => {
    const current = latest.current[column] ?? null;
    if (picked !== null && current !== picked) {
      const cleared = setSlot(latest.current, column, null);
      if (isSpent(cleared, picked, options)) return;
      setDraft(setSlot(cleared, column, picked));
      return;
    }
    setDraft(setSlot(latest.current, column, null));
  };

  /**
   * Proposer — ou attendre le premier instant où c'est possible.
   *
   * En simultané, l'adversaire joue pendant qu'on réfléchit : la ligne est
   * neutralisée une demi-seconde à chaque fois que l'écran met sa proposition
   * en scène. Une frappe tombée dans cette fenêtre disparaissait sans un mot.
   * On retient donc l'intention et on l'envoie dès que la file rend la main ;
   * si la manche s'est terminée entre-temps, la ligne disparaît avec elle et
   * rien ne part.
   */
  const submit = () => {
    const guess = toCode(latest.current);
    if (guess === null) return;
    if (input.disabled) {
      setArmed(true);
      return;
    }
    input.onSubmit(guess);
  };

  useEffect(() => {
    if (!armed || input.disabled) return;
    const guess = toCode(latest.current);
    setArmed(false);
    if (guess !== null) input.onSubmit(guess);
  }, [armed, input]);

  // Abonnement refait à chaque rendu : le gestionnaire doit lire le dernier
  // brouillon, pas celui d'un rendu précédent. Il reste actif même quand la
  // ligne est neutralisée : bâtir une proposition n'envoie rien, et perdre des
  // frappes pendant l'animation d'un `sync` serait incompréhensible.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === 'Enter') {
        event.preventDefault();
        submit();
        return;
      }
      if (event.key === 'Backspace' || event.key === 'Delete') {
        event.preventDefault();
        setDraft(eraseLast(latest.current));
        return;
      }
      const colour = colourFromKey(event.key, options.couleurs);
      if (colour === null) return;
      event.preventDefault();
      place(colour);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <motion.div
      layout
      transition={SPRING.row}
      className="flex flex-col gap-2 rounded-xl p-2"
      style={{ background: 'rgb(8 10 13 / 0.5)', boxShadow: `inset 0 0 0 1.5px ${accent}` }}
    >
      <div className="flex items-center gap-2">
        <span className="tnum w-5 shrink-0 text-right text-xs font-bold" style={{ color: accent }}>
          {index + 1}
        </span>

        <span className="flex flex-wrap gap-1">
          {draft.map((slot, column) => (
            <motion.span
              key={column}
              className="relative flex"
              animate={{ scale: column === cursor && !full ? 1.05 : 1 }}
              transition={SPRING.chip}
            >
              <ColourChip
                colour={slot}
                // Le logement de saisie se touche : il porte la taille d'une
                // cible, pas celle d'une vignette d'historique.
                size="lg"
                selected={column === cursor && !full}
                onClick={() => touchSlot(column)}
                disabled={slot === null && picked === null}
                label={`Colonne ${String(column + 1)}, ${colourLabel(slot)}${
                  slot === null ? '' : ' — cliquez pour reprendre'
                }`}
              />
            </motion.span>
          ))}
        </span>

        <button
          type="button"
          onClick={submit}
          disabled={!full}
          className="mm-neon ml-auto min-h-11 shrink-0 rounded-xl px-4 py-2 text-sm"
        >
          {armed ? 'Envoi…' : 'Proposer'}
        </button>
      </div>

      <Palette
        couleurs={options.couleurs}
        selected={picked}
        onPick={place}
        spent={spent}
        size="lg"
        showKeys
      />
    </motion.div>
  );
}

/**
 * Un essai encore à jouer : le logement existe, il est vide, il compte.
 *
 * `awaiting` marque celui où tombera la proposition qu'on est en train de bâtir
 * dans la barre du bas : sans lui, la grille du téléphone ne dirait plus à quel
 * rang on en est, et la ligne se poserait de nulle part.
 */
function GhostRow({
  index,
  colonnes,
  awaiting = false,
  accent,
}: {
  index: number;
  colonnes: number;
  awaiting?: boolean;
  accent?: string;
}) {
  const columns = Array.from({ length: colonnes }, (_, column) => column);
  return (
    <li
      className={`flex items-center gap-2 rounded-xl px-1.5 py-0.5 ${awaiting ? '' : 'opacity-35'}`}
      style={awaiting ? { boxShadow: `inset 0 0 0 1.5px ${accent ?? 'var(--neon)'}` } : undefined}
      aria-hidden="true"
    >
      <span
        className="tnum w-5 shrink-0 text-right text-[11px]"
        style={{ color: awaiting ? (accent ?? 'var(--neon)') : 'var(--ink-lo)' }}
      >
        {index + 1}
      </span>
      <span className="flex gap-1">
        {columns.map((column) => (
          <span
            key={column}
            className="block size-6 rounded-full"
            style={{
              boxShadow: `inset 0 0 0 1px ${awaiting ? (accent ?? 'var(--neon)') : 'var(--line-soft)'}`,
            }}
          />
        ))}
      </span>
      {awaiting && (
        <span className="hud ml-auto pr-1" style={{ color: accent ?? 'var(--neon)' }}>
          à vous, en bas
        </span>
      )}
    </li>
  );
}
