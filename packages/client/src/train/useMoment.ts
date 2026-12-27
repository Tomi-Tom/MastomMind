/**
 * Le grand moment de la fin de manche : quand il se joue, et quand il est fini.
 *
 * Partagé par la table en 16:9 et par celle du téléphone : la scène change,
 * pas son horloge.
 */

import { useEffect, useRef, useState } from 'react';

import { prefersReducedMotion } from '../anim/tokens.js';
import { qualite } from '../lib/qualite/index.js';
import type { BeatView } from '../lib/store.js';
import { MOMENT_MS } from './Arrivees.js';

export function useMoment(beat: BeatView | null, finished: boolean, round: number): { enCours: boolean } {
  const [moment, setMoment] = useState<{ cle: string; fini: boolean } | null>(null);
  const joue = useRef('');
  const minuterie = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cleManche = `${String(round)}`;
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
    window.dispatchEvent(new CustomEvent('mastommind:moment', { detail: { round } }));
    // La minuterie ne dépend pas des battements suivants : la fin de manche
    // arrive pendant la scène, et elle ne doit pas l'interrompre.
    if (minuterie.current !== null) clearTimeout(minuterie.current);
    minuterie.current = setTimeout(() => setMoment({ cle: cleManche, fini: true }), MOMENT_MS);
    // Le moment se déclenche sur le battement, pas sur chaque rendu.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [beat?.id]);

  // Nouvelle manche : la scène repart à zéro.
  useEffect(() => {
    if (!finished) setMoment(null);
  }, [finished]);

  return { enCours: moment !== null && !moment.fini };
}
