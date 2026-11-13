/**
 * « Réclamer la manche », dans la disposition souple : un billet du Train en
 * bandeau, sous la consigne. Même logique que la table en 16:9 (voir
 * `train/Billet.tsx` et `lib/reclamation.ts`).
 */

import { claimRound } from '../lib/actions.js';
import { formatCountdown, useRemaining } from '../lib/clock.js';
import type { Reclamation } from '../lib/reclamation.js';

export function BandeauReclamation({
  reclamation,
  foeName,
  offset,
}: {
  reclamation: Reclamation;
  foeName: string;
  offset: number | null;
}) {
  const deadline =
    reclamation.etat === 'en-cours' || reclamation.etat === 'contre-moi'
      ? reclamation.deadline
      : reclamation.etat === 'bientot'
        ? reclamation.at
        : null;
  const reste = useRemaining(deadline, offset);
  const compte = deadline === null ? null : formatCountdown(reste);

  if (reclamation.etat === 'aucune') return null;

  if (reclamation.etat === 'bientot') {
    return (
      <p className="text-center text-xs" style={{ color: 'var(--ink-lo)' }} role="status">
        {foeName} ne propose plus ? Vous pourrez réclamer la manche dans {compte}.
      </p>
    );
  }

  const contre = reclamation.etat === 'contre-moi';
  return (
    <div
      className="flex flex-wrap items-center justify-center gap-3 rounded-xl px-3 py-2 text-sm"
      style={{
        background: contre ? 'var(--danger)' : 'rgb(246 217 184 / 0.95)',
        color: contre ? '#1a0303' : '#3b2a1c',
      }}
      role={contre ? 'alert' : 'status'}
    >
      <span className="font-bold uppercase tracking-wide">
        {reclamation.etat === 'possible'
          ? 'Billet de réclamation'
          : reclamation.etat === 'en-cours'
            ? 'Réclamation poinçonnée'
            : 'Le contrôleur siffle'}
      </span>
      <span>
        {reclamation.etat === 'possible'
          ? `${foeName} ne propose plus depuis deux minutes.`
          : reclamation.etat === 'en-cours'
            ? `${foeName} doit proposer, sinon la manche est à vous.`
            : `${foeName} attend votre proposition.`}
      </span>
      {reclamation.etat === 'possible' ? (
        <button
          type="button"
          className="min-h-11 rounded-full px-4 py-2 text-sm font-bold"
          style={{ background: '#b5302a', color: '#fff4e6' }}
          onClick={() => void claimRound()}
        >
          Réclamer la manche
        </button>
      ) : (
        compte !== null && (
          <span className="tnum rounded-md px-2 py-1 text-base font-bold" role="timer" style={{ background: 'rgb(8 10 13 / 0.85)', color: '#f3ecda' }}>
            {compte}
          </span>
        )
      )}
    </div>
  );
}
