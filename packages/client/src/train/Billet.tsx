/**
 * Le billet de réclamation : « réclamer la manche », à la façon du Train.
 *
 * Quand l'adversaire ne propose plus depuis deux minutes alors qu'on n'a plus
 * rien à faire, le contrôleur tend un billet de réclamation ; on le poinçonne
 * (la poinçonneuse dit alors « Réclamer »). Le contrôleur siffle : l'adversaire
 * a 60 s pour composter une rangée, sinon la manche est à celui qui l'a
 * réclamée (R73 bis, R81 bis).
 *
 * Le billet prend la place de la consigne, au centre de la nappe : c'est là
 * qu'on regarde quand on attend.
 */

import type { JSX } from 'react';

import { formatCountdown, useRemaining } from '../lib/clock.js';
import type { Reclamation } from '../lib/reclamation.js';

export function BilletReclamation({
  reclamation,
  foeName,
  offset,
}: {
  reclamation: Reclamation;
  foeName: string;
  offset: number | null;
}): JSX.Element | null {
  const deadline =
    reclamation.etat === 'en-cours' || reclamation.etat === 'contre-moi' ? reclamation.deadline : null;
  const reste = useRemaining(deadline, offset);

  if (reclamation.etat === 'aucune' || reclamation.etat === 'bientot') return null;

  if (reclamation.etat === 'possible') {
    return (
      <div className="reclam reclam--offert" role="status">
        <span className="reclam-tete">
          <Sifflet />
          Billet de réclamation
        </span>
        <span className="reclam-texte">
          {foeName} ne propose plus depuis deux minutes. <em>Poinçonnez</em> pour réclamer la manche.
        </span>
      </div>
    );
  }

  const compte = deadline === null ? null : formatCountdown(reste);
  if (reclamation.etat === 'en-cours') {
    return (
      <div className="reclam reclam--poinconne" role="status">
        <span className="reclam-tete">
          <Sifflet />
          Réclamation poinçonnée
        </span>
        <span className="reclam-texte">
          Le contrôleur a sifflé : {foeName} doit composter une rangée, sinon la manche est à vous.
        </span>
        {compte !== null && (
          <span className="reclam-compte" role="timer" aria-label={`Temps laissé à ${foeName} : ${compte}`}>
            {compte}
          </span>
        )}
      </div>
    );
  }

  return (
    <div className="reclam reclam--contre" role="alert">
      <span className="reclam-tete">
        <Sifflet />
        Le contrôleur siffle
      </span>
      <span className="reclam-texte">
        <b>{foeName} attend votre proposition.</b> Compostez une rangée, ou la manche lui revient.
      </span>
      {compte !== null && (
        <span className="reclam-compte" role="timer" aria-label={`${foeName} attend votre proposition : ${compte}`}>
          {compte}
        </span>
      )}
    </div>
  );
}

/** Le sifflet du contrôleur, en trait. */
function Sifflet(): JSX.Element {
  return (
    <svg className="reclam-sifflet" viewBox="0 0 32 20" aria-hidden="true" focusable="false">
      <path d="M2 7h14a7 7 0 1 1-6.6 9.3L4 12H2z" fill="currentColor" />
      <circle cx="16" cy="13" r="3" fill="#fbf2df" />
      <path d="M22 3l3-2M26 6l4-1M21 1l1-1" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}
