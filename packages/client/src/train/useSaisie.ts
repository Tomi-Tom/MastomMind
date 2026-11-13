/**
 * La saisie d'une rangée — proposition ou code secret — sur la table du Train.
 *
 * Même logique que `GuessComposer` et `CodeComposer` (on ne la change pas, on
 * la rhabille) : une couleur tombe dans le premier trou libre ; sur une rangée
 * pleine, la couleur retenue attend qu'on désigne le trou à corriger ; un clic
 * sur un trou le vide. Le clavier fait la même chose : chiffres, Retour
 * arrière, Entrée.
 *
 * Une proposition demandée pendant que l'écran rattrape le serveur est
 * retenue, puis part au premier instant possible (voir `GuessComposer`).
 */

import { useEffect, useRef, useState } from 'react';

import type { RoomOptions } from '@mastommind/engine';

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

export interface Saisie {
  draft: Draft;
  picked: number | null;
  full: boolean;
  cursor: number;
  armed: boolean;
  spent: readonly number[];
  place: (colour: number) => void;
  touch: (column: number) => void;
  erase: () => void;
  clear: () => void;
  shuffle: () => void;
  submit: () => void;
}

export function useSaisie({
  options,
  rang,
  actif,
  disabled,
  onSubmit,
}: {
  options: RoomOptions;
  /** Ce qui identifie la rangée : quand il change, la saisie repart à vide. */
  rang: string;
  /** Faux : le clavier n'écoute pas (rien à saisir en ce moment). */
  actif: boolean;
  disabled: boolean;
  onSubmit: (code: number[]) => void;
}): Saisie {
  const [draft, setDraftState] = useState<Draft>(() => emptyDraft(options.colonnes));
  const [picked, setPicked] = useState<number | null>(null);
  const [armed, setArmed] = useState(false);
  const latest = useRef<Draft>(draft);
  const setDraft = (next: Draft): void => {
    latest.current = next;
    setDraftState(next);
  };

  useEffect(() => {
    setDraft(emptyDraft(options.colonnes));
    setPicked(null);
    setArmed(false);
    // `setDraft` n'écrit que dans une référence et un état : il est stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rang, options.colonnes]);

  const place = (colour: number) => {
    if (colour >= options.couleurs) return;
    setPicked(colour);
    setDraft(placeColour(latest.current, colour, options));
  };

  const touch = (column: number) => {
    const current = latest.current[column] ?? null;
    if (picked !== null && current !== picked) {
      const cleared = setSlot(latest.current, column, null);
      if (isSpent(cleared, picked, options)) return;
      setDraft(setSlot(cleared, column, picked));
      return;
    }
    setDraft(setSlot(latest.current, column, null));
  };

  const erase = () => setDraft(eraseLast(latest.current));
  const clear = () => {
    setPicked(null);
    setDraft(emptyDraft(options.colonnes));
  };

  /** Un code au hasard, pour qui veut jouer vite (comme `CodeComposer`). */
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

  const submit = () => {
    const code = toCode(latest.current);
    if (code === null) return;
    if (disabled) {
      setArmed(true);
      return;
    }
    onSubmit(code);
  };

  useEffect(() => {
    if (!armed || disabled) return;
    const code = toCode(latest.current);
    setArmed(false);
    if (code !== null && actif) onSubmit(code);
  }, [armed, disabled, actif, onSubmit]);

  // Abonnement refait à chaque rendu : le gestionnaire lit le dernier brouillon.
  useEffect(() => {
    if (!actif) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const cible = event.target as HTMLElement | null;
      if (cible?.closest?.('input, textarea, select, [role="dialog"]')) return;
      if (event.key === 'Enter') {
        event.preventDefault();
        submit();
        return;
      }
      if (event.key === 'Backspace' || event.key === 'Delete') {
        event.preventDefault();
        erase();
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

  return {
    draft,
    picked,
    full: isDraftFull(draft),
    cursor: nextSlot(draft),
    armed,
    spent: options.doublons ? [] : draft.filter((slot): slot is number => slot !== null),
    place,
    touch,
    erase,
    clear,
    shuffle,
    submit,
  };
}
