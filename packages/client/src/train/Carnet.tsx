/**
 * Le carnet du contrôleur : le menu du Train, le même partout.
 *
 * Il s'ouvre du hall, du salon et de la table, au même coin, avec la même
 * plaque émaillée : rendu (Auto, Économie, Équilibré, Splendide), son, règle
 * en quelques lignes, et les sorties propres à l'écran (quitter la table,
 * abandonner le match).
 */

import { BoutonSon, LienArcade } from '@tombp/arcade';
import { useEffect, useRef, useState, type JSX, type ReactNode } from 'react';

import { NOMS, qualite, useQualite, type Choix } from '../lib/qualite/index.js';

const CHOIX: readonly { valeur: Choix; nom: string; note: string }[] = [
  { valeur: 'auto', nom: 'Auto', note: 'le train s’adapte à la machine' },
  { valeur: 'bas', nom: NOMS.bas, note: 'paysage et lumière immobiles' },
  { valeur: 'moyen', nom: NOMS.moyen, note: 'collines et poteaux qui défilent' },
  { valeur: 'haut', nom: NOMS.haut, note: 'trois plans, le wagon bat les rails' },
];

export interface CarnetProps {
  /** Actions propres à l'écran, sous les réglages. */
  actions?: ReactNode;
  className?: string;
}

export function Carnet({ actions, className = '' }: CarnetProps): JSX.Element {
  const [ouvert, setOuvert] = useState(false);
  const etat = useQualite();
  const bouton = useRef<HTMLButtonElement>(null);
  const panneau = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ouvert) return;
    panneau.current?.querySelector<HTMLElement>('button, a')?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOuvert(false);
        bouton.current?.focus({ preventScroll: true });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ouvert]);

  return (
    <div className={`carnet ${className}`}>
      <div className="carnet-plaques">
        <BoutonSon className="plaque-son" />
        <button
          ref={bouton}
          type="button"
          className="plaque"
          aria-expanded={ouvert}
          aria-haspopup="dialog"
          onClick={() => setOuvert((v) => !v)}
        >
          Menu
        </button>
      </div>
      {ouvert && (
        <>
          <div className="carnet-voile" aria-hidden="true" onClick={() => setOuvert(false)} />
          <div ref={panneau} className="carnet-panneau" role="dialog" aria-modal="true" aria-label="Carnet du contrôleur">
            <header className="carnet-tete">
              <span>Carnet du contrôleur</span>
              <button type="button" className="carnet-fermer" onClick={() => setOuvert(false)} aria-label="Fermer le carnet">
                ×
              </button>
            </header>
            <fieldset className="carnet-rendu">
              <legend>Rendu</legend>
              {CHOIX.map((c) => (
                <label key={c.valeur} className={etat.choix === c.valeur ? 'est-choisi' : ''}>
                  <input
                    type="radio"
                    name="rendu"
                    checked={etat.choix === c.valeur}
                    onChange={() => qualite().choisir(c.valeur)}
                  />
                  <b>{c.nom}</b>
                  <small>
                    {c.valeur === 'auto' ? `${c.note} (en ce moment : ${NOMS[etat.palier]})` : c.note}
                  </small>
                </label>
              ))}
            </fieldset>
            <div className="carnet-regle">
              <b>La règle en trois lignes</b>
              <p>
                Chacun cache un code, chacun cherche celui de l’autre. À chaque rangée compostée, des pions
                noirs disent les bonnes couleurs à la bonne place, des blancs les bonnes couleurs mal placées :
                le verdict dit <strong>combien</strong>, jamais <strong>où</strong>.
              </p>
              <p>Clavier : 1 à 8 posent une fiche, Retour arrière la retire, Entrée composte.</p>
            </div>
            <div className="carnet-actions">
              {actions}
              <LienArcade id="TBP-004" className="carnet-arcade" />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
