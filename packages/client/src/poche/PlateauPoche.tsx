/**
 * Le plateau de voyage, tenu dans la main.
 *
 * Les rangées sont ancrées **en bas** : la dernière jouée est toujours juste
 * au-dessus du billet qu'on compose, et les précédentes remontent. Une rangée
 * jouée est un billet clair, le plus grand possible ; les essais qui restent,
 * en haut, se serrent pour lui laisser la place. Toute la partie tient sans
 * défiler : la hauteur d'une rangée se déduit de la place disponible.
 */

import { useEffect, useRef, type CSSProperties, type JSX, type ReactNode } from 'react';

import type { Attempt } from '@mastommind/engine';

import { colourLabel } from '../anim/tokens.js';
import { revelation, tempoAffichage } from '../lib/tempo.js';
import { Fiche, Marques, TitresVerdict } from '../train/Fiche.js';

export interface PlateauPocheProps {
  label: string;
  attempts: readonly Attempt[];
  allowed: number;
  colonnes: number;
  /** Rang de la rangée qui vient d'être jouée. */
  latestIndex: number | null;
  /** La dernière rangée a cassé le code. */
  casse: boolean;
  /** Le code cherché : son volet, et ce qu'il y a dessous s'il est ouvert. */
  volet: { titre: string; code: readonly number[] | null; note: ReactNode };
}

export function PlateauPoche({
  label,
  attempts,
  allowed,
  colonnes,
  latestIndex,
  casse,
  volet,
}: PlateauPocheProps): JSX.Element {
  const cadre = useRef<HTMLDivElement>(null);
  const reste = Math.max(0, allowed - attempts.length);

  // Quinze essais sur un petit écran débordent : on reste sur les derniers.
  useEffect(() => {
    const el = cadre.current;
    if (el !== null) el.scrollTop = el.scrollHeight;
  }, [attempts.length]);

  return (
    <section className="pk-plateau" aria-label={label} data-colonnes={colonnes} style={{ '--n': allowed, '--j': attempts.length, '--cols': colonnes } as CSSProperties}>
      <header className="pk-volet">
        <span className={`pk-volet-code${volet.code === null ? '' : ' est-ouvert'}`}>
          <span className="pk-volet-titre">{volet.titre}</span>
          {volet.code !== null && (
            <span className="pk-volet-fiches">
              {volet.code.map((c, i) => (
                <Fiche key={i} colour={c} label={`Place ${String(i + 1)}, ${colourLabel(c)}`} />
              ))}
            </span>
          )}
        </span>
        {/* Le code ouvert prend la place de la note. */}
        <span className="pk-volet-note">{volet.code === null && volet.note}</span>
        <TitresVerdict />
      </header>
      <div className="pk-cadre" ref={cadre}>
        <ol className="pk-rangs">
          {Array.from({ length: reste }, (_, i) => (
            <li key={`f${String(i)}`} className="pk-rang pk-rang--futur" aria-hidden="true">
              <span className="pk-num" />
              <span className="trous">
                {Array.from({ length: colonnes }, (_, column) => (
                  <span key={column} className="trou" />
                ))}
              </span>
            </li>
          ))}
          {attempts.map((attempt, index) => {
            const pose = index === latestIndex;
            const r = pose ? revelation(colonnes, tempoAffichage()) : null;
            const derniere = index === attempts.length - 1;
            return (
              <li
                key={`p${String(index)}`}
                className={`pk-rang${pose ? ' rang--pose' : ''}${derniere ? ' est-derniere' : ''}${
                  casse && derniere ? ' est-cassee' : ''
                }`}
              >
                <span className="pk-num">{index + 1}</span>
                <span className="trous">
                  {attempt.guess.map((colour, column) => (
                    <span key={column} className="trou">
                      <Fiche
                        colour={colour}
                        label={`Place ${String(column + 1)}, ${colourLabel(colour)}`}
                        className={pose ? 'fiche--tombe' : ''}
                        style={r ? ({ '--at': `${String(r.pegsAt[column] ?? 0)}ms` } as CSSProperties) : undefined}
                      />
                    </span>
                  ))}
                </span>
                <Marques mark={attempt.mark} colonnes={colonnes} pose={pose} />
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
