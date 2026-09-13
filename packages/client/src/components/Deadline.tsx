/**
 * Le compte à rebours d'une action, sur l'horloge du serveur.
 *
 * Le serveur tient déjà ces minuteries pour reprendre la main sur un joueur
 * absent : passé le délai, il compose un code au hasard ou joue une proposition
 * au hasard à sa place. Les cacher reviendrait à laisser un essai se consommer
 * sans le moindre avertissement.
 *
 * L'échéance est exprimée **dans l'horloge du serveur** : on ne la compare
 * jamais à `Date.now()` brut mais à une heure locale corrigée du décalage
 * mesuré au premier `sync` (voir `lib/clock.ts`). Une machine réglée dix
 * minutes en avance afficherait sinon un tour déjà perdu.
 */

import { motion } from 'motion/react';

import { elapsedRatio, formatCountdown, useRemaining } from '../lib/clock.js';

export interface DeadlineProps {
  /** Échéance dans l'horloge du serveur, `null` si ce siège n'a rien à jouer. */
  deadline: number | null;
  /** Durée pleine de la minuterie, pour dessiner une barre qui se vide. */
  durationMs: number | null;
  /** `serverNow - Date.now()`, mesuré une fois et conservé. */
  offset: number | null;
  label?: string;
  /** Couleur au repos ; l'urgence prend le pas dessus. */
  accent?: string;
  compact?: boolean;
}

/** Sous ce seuil, la minuterie devient une alerte. */
const WARN_MS = 15_000;
const DANGER_MS = 6_000;

export function Deadline({
  deadline,
  durationMs,
  offset,
  label = 'Temps pour jouer',
  accent = 'var(--neon)',
  compact = false,
}: DeadlineProps) {
  const remaining = useRemaining(deadline, offset);
  // Le rendu suit le tic de `useRemaining` : la part écoulée se relit à la même
  // cadence, sans seconde minuterie.
  const ratio = elapsedRatio(deadline, durationMs, offset, Date.now());

  if (deadline === null) return null;

  const tone =
    remaining <= DANGER_MS ? 'var(--danger)' : remaining <= WARN_MS ? 'var(--warn)' : accent;
  const urgent = remaining <= DANGER_MS;

  if (compact) {
    return (
      <span
        className="tnum rounded-lg px-2 py-0.5 text-xs font-bold"
        style={{ color: tone, background: 'rgb(8 10 13 / 0.6)', boxShadow: `inset 0 0 0 1px ${tone}` }}
        role="timer"
        aria-label={`${label} : ${formatCountdown(remaining)}`}
      >
        {formatCountdown(remaining)}
      </span>
    );
  }

  return (
    <div className="flex w-full flex-col gap-1" role="timer" aria-label={label}>
      <div className="flex items-baseline justify-between gap-3">
        <span className="hud">{label}</span>
        <motion.span
          className="tnum text-sm font-bold"
          style={{ color: tone }}
          animate={urgent ? { scale: [1, 1.12, 1] } : { scale: 1 }}
          transition={urgent ? { duration: 1, repeat: Infinity } : { duration: 0.2 }}
        >
          {formatCountdown(remaining)}
        </motion.span>
      </div>
      <div className="h-1 w-full overflow-hidden rounded-full" style={{ background: 'rgb(8 10 13 / 0.7)' }}>
        <div
          className="h-full rounded-full transition-[width] duration-200 ease-linear"
          style={{ width: `${String(Math.round((1 - ratio) * 100))}%`, background: tone, boxShadow: `0 0 10px -2px ${tone}` }}
        />
      </div>
    </div>
  );
}
