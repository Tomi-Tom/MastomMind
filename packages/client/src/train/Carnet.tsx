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
import { createPortal } from 'react-dom';

import { useDoigt, useRetour } from '../lib/telephone.js';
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
  /**
   * Au téléphone : une seule plaque dehors, le son rangé dedans, et le bouton
   * « retour » qui ferme.
   */
  poche?: boolean;
}

export function Carnet({ actions, className = '', poche = false }: CarnetProps): JSX.Element {
  const [ouvert, setOuvert] = useState(false);
  const etat = useQualite();
  const doigt = useDoigt();
  const bouton = useRef<HTMLButtonElement>(null);
  const panneau = useRef<HTMLDivElement>(null);
  useRetour(poche && ouvert, () => setOuvert(false));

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

  // Au téléphone, sortir ne se cherche pas : les actions passent avant les réglages.
  const sorties = (
    <div
      className="carnet-actions"
      onClick={(event) => {
        // « Oui » a répondu : la feuille se retire devant ce qui suit.
        if (poche && (event.target as Element).closest('.carnet-action--danger') !== null) setOuvert(false);
      }}
    >
      {actions}
      <LienArcade id="TBP-004" className="carnet-arcade" />
    </div>
  );

  return (
    <div className={`carnet ${className}`}>
      <div className="carnet-plaques">
        {!poche && <BoutonSon className="plaque-son" />}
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
      {ouvert && dehors(poche, (
        <>
          <div className="carnet-voile" aria-hidden="true" onClick={() => setOuvert(false)} />
          <div ref={panneau} className={`carnet-panneau${poche ? ' carnet-panneau--poche' : ''}`} role="dialog" aria-modal="true" aria-label="Carnet du contrôleur">
            <header className="carnet-tete">
              <span>Carnet du contrôleur</span>
              <button type="button" className="carnet-fermer" onClick={() => setOuvert(false)} aria-label="Fermer le carnet">
                ×
              </button>
            </header>
            {poche && (
              <div className="carnet-son">
                <BoutonSon className="plaque-son" />
                <span>Couper ou remettre le son</span>
              </div>
            )}
            {poche && sorties}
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
                    {c.valeur === 'auto' ? `${c.note} (en ce moment\u00a0: ${NOMS[etat.palier]})` : c.note}
                  </small>
                </label>
              ))}
            </fieldset>
            <div className="carnet-regle">
              <b>La règle en trois lignes</b>
              <p>
                Chacun cache un code, chacun cherche celui de l’autre. À chaque essai, le chiffre sur fond noir compte
                les fiches bien placées, le chiffre sur fond blanc celles de la bonne couleur mais mal placées : le
                verdict dit <strong>combien</strong>, jamais <strong>où</strong>.
              </p>
              {doigt ? (
                <p>
                  Au pouce : touchez une place, puis une couleur, pour corriger. Une fiche se glisse aussi d’une place
                  à l’autre. Billet plein, poussez-le dans la fente. « Reprendre » recopie votre dernière rangée ;
                  appuyez encore pour remonter.
                </p>
              ) : (
                <p>Clavier : 1 à 8 posent une fiche, Retour arrière la retire, Entrée composte.</p>
              )}
            </div>
            {!poche && sorties}
          </div>
        </>
      ))}
    </div>
  );
}

/**
 * Sur grand écran, le carnet sort de la scène : mis à l'échelle avec elle, ses
 * textes seraient trop petits dans une fenêtre moyenne.
 */
function dehors(poche: boolean, feuille: ReactNode): ReactNode {
  return poche ? feuille : createPortal(feuille, document.body);
}
