/**
 * Composer son code secret (phase `'composing'`).
 *
 * Poser un code doit être agréable : on clique une couleur, elle tombe dans le
 * premier logement libre ; on clique un logement pour le reprendre ; on scelle
 * quand la ligne est pleine. Le clavier fait la même chose plus vite — les
 * chiffres posent, Retour arrière efface, Entrée scelle.
 *
 * Une fois scellé, un code ne se modifie plus jamais (R114, D7) : le bouton le
 * dit avec ce mot-là, et pas « valider », parce que c'est une porte à sens
 * unique. La vérification de doublon (R24) est faite ici, avant l'envoi, pour
 * que la contrainte se voie au lieu de revenir en refus.
 */

import { motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';

import type { RoomOptions } from '@mastommind/engine';

import { colourLabel, SPRING } from '../anim/tokens.js';
import {
  colourFromKey,
  emptyDraft,
  eraseLast,
  isDraftFull,
  isSpent,
  nextSlot,
  placeColour,
  setSlot,
  toCode,
  type Draft,
} from '../lib/duel.js';
import { ColourChip } from './ColourChip.js';
import { Palette } from './Palette.js';

export interface CodeComposerProps {
  /** Options figées du match : longueur, réserve, doublons (R14). */
  options: RoomOptions;
  /** `!game.canSubmitCode || syncing` : on neutralise sans faire disparaître. */
  disabled: boolean;
  onSubmit: (code: number[]) => void;
}

export function CodeComposer({ options, disabled, onSubmit }: CodeComposerProps) {
  const [draft, setDraftState] = useState<Draft>(() => emptyDraft(options.colonnes));
  const [picked, setPicked] = useState<number | null>(null);

  /**
   * Miroir synchrone du brouillon.
   *
   * Deux frappes tombées dans la même tâche — le dernier pion puis Entrée, d'un
   * joueur rapide — liraient toutes deux l'état du rendu précédent, et l'envoi
   * partirait sur une ligne encore trouée. La référence, elle, est à jour dès
   * la première.
   */
  const latest = useRef<Draft>(draft);
  const setDraft = (next: Draft): void => {
    latest.current = next;
    setDraftState(next);
  };

  const full = isDraftFull(draft);
  const cursor = nextSlot(draft);
  const missing = draft.filter((slot) => slot === null).length;
  const spent = options.doublons ? [] : draft.filter((slot): slot is number => slot !== null);

  /**
   * Poser une couleur : elle tombe dans le premier logement libre.
   *
   * Sur une ligne pleine, elle est seulement *retenue* — le clic suivant sur un
   * logement l'y installe. C'est ce qui permet de corriger une seule colonne
   * sans avoir à défaire tout ce qui suit.
   */
  const place = (colour: number) => {
    setPicked(colour);
    setDraft(placeColour(latest.current, colour, options));
  };

  /**
   * Un clic sur un logement : on y pose la couleur retenue, ou on le vide.
   *
   * Reprendre un pion sans tout effacer est ce qui rend la composition
   * confortable — un code de six pions ne se recommence pas pour une erreur.
   */
  const touchSlot = (index: number) => {
    const current = latest.current[index] ?? null;
    if (picked !== null && current !== picked) {
      const cleared = setSlot(latest.current, index, null);
      if (isSpent(cleared, picked, options)) return;
      setDraft(setSlot(cleared, index, picked));
      return;
    }
    setDraft(setSlot(latest.current, index, null));
  };

  const submit = () => {
    if (disabled) return;
    const code = toCode(latest.current);
    if (code === null) return;
    onSubmit(code);
  };

  /** Un code au hasard, pour qui veut jouer vite. Tiré ici : le moteur, lui, ne connaît pas l'entropie ambiante (R143). */
  const shuffle = () => {
    let next = emptyDraft(options.colonnes);
    for (let index = 0; index < options.colonnes; index += 1) {
      const pool = Array.from({ length: options.couleurs }, (_, colour) => colour).filter(
        (colour) => !isSpent(next, colour, options),
      );
      const draw = pool[Math.floor(Math.random() * pool.length)];
      if (draw === undefined) break;
      next = setSlot(next, index, draw);
    }
    setPicked(null);
    setDraft(next);
  };

  // Le clavier, sur la fenêtre : cet écran n'a aucun champ de saisie, rien à
  // disputer. On laisse néanmoins passer les raccourcis système.
  //
  // Il reste actif même quand `disabled` : composer ne parle à personne, et
  // couper la saisie pendant la demi-seconde d'animation d'un `sync` ferait
  // perdre des frappes sans que rien ne l'explique. Seul l'envoi est retenu.
  //
  // L'abonnement est refait à chaque rendu, volontairement : le gestionnaire
  // lit `draft` et doit voir le dernier, jamais celui d'un rendu précédent.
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
    <motion.section
      initial={{ y: 18, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={SPRING.panel}
      // Marges resserrées au téléphone : les 24 px de côté coûtaient la rangée
      // de la réserve, qui se cassait en deux pour quelques pixels.
      className="mm-glass flex w-[min(38rem,100%)] flex-col items-center gap-4 rounded-[26px] p-4 sm:gap-5 sm:p-6"
      aria-label="Composition de votre code"
    >
      <header className="flex flex-col items-center gap-1 text-center">
        <span className="hud" style={{ color: 'var(--neon)' }}>
          Votre code secret
        </span>
        <p className="text-sm" style={{ color: 'var(--ink-mid)' }}>
          {options.colonnes} pions à faire chercher à votre adversaire.
          {options.doublons
            ? ' Une couleur peut servir plusieurs fois.'
            : ' Toutes les couleurs doivent être différentes.'}
        </p>
      </header>

      <div className="mm-inset flex flex-wrap items-center justify-center gap-2 p-3">
        {draft.map((slot, index) => (
          <motion.span
            key={index}
            className="relative flex"
            animate={{ scale: index === cursor && !full ? 1.06 : 1 }}
            transition={SPRING.chip}
          >
            <ColourChip
              colour={slot}
              size="xl"
              selected={index === cursor && !full}
              onClick={() => touchSlot(index)}
              label={`Colonne ${String(index + 1)}, ${colourLabel(slot)}${
                slot === null ? '' : ' — cliquez pour reprendre'
              }`}
            />
            {index === cursor && (
              <span
                aria-hidden="true"
                className="anim-blink pointer-events-none absolute -bottom-1 left-1/2 h-0.5 w-6 -translate-x-1/2 rounded-full"
                style={{ background: 'var(--neon)' }}
              />
            )}
          </motion.span>
        ))}
      </div>

      <Palette
        couleurs={options.couleurs}
        selected={picked}
        onPick={place}
        spent={spent}
      />

      {/* Le geste qui engage est seul sur sa ligne, en bas et pleine largeur :
          serré entre deux boutons secondaires, « Sceller ce code » se repliait
          sur trois lignes au téléphone et ressemblait à une case cochée. */}
      <div className="flex w-full flex-col gap-2">
        <div className="flex w-full items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => setDraft(emptyDraft(options.colonnes))}
            disabled={nextSlot(draft) === 0}
            className="mm-ghost min-h-11 flex-1 px-4 py-2.5 text-sm"
          >
            Tout effacer
          </button>
          <button type="button" onClick={shuffle} className="mm-ghost min-h-11 flex-1 px-4 py-2.5 text-sm">
            Au hasard
          </button>
        </div>
        <button
          type="button"
          onClick={submit}
          disabled={disabled || !full}
          className={`mm-neon min-h-13 w-full rounded-2xl px-5 py-3.5 text-base ${
            full && !disabled ? 'anim-pulse' : ''
          }`}
        >
          {full ? 'Sceller ce code' : `Encore ${String(missing)} pion${missing > 1 ? 's' : ''}`}
        </button>
      </div>

      {/* Le mode d'emploi du clavier ne parle qu'à qui en a un ; au doigt, il
          vole six lignes à un écran qui en manque déjà. La phrase qui compte —
          un code scellé ne se modifie plus — reste, elle, pour tout le monde. */}
      <p className="text-center text-[11px]" style={{ color: 'var(--ink-lo)' }}>
        <span className="hidden lg:inline">
          Clavier : <b>1</b>–<b>{options.couleurs}</b> posent une couleur, <b>Retour arrière</b>{' '}
          efface, <b>Entrée</b> scelle.{' '}
        </span>
        Un code scellé ne se modifie plus.
      </p>
    </motion.section>
  );
}
