/**
 * Le jeu de voyage en bakélite : un plateau de rangées, et son volet.
 *
 * Les rangées se remplissent de bas en haut, comme sur un vrai plateau. Une
 * rangée jouée est un billet composté, clair sur le bois ; celle qu'on compose
 * est cernée d'orange ; les vides s'effacent, et disent combien il en reste. En haut, le logement du code :
 * - sur mon plateau, le code que je cherche, sous un volet de bakélite à
 *   charnière, fermé jusqu'à la fin de la manche (R98) — il s'ouvre alors ;
 * - sur celui de l'adversaire, mon propre code, que je connais (R104) ; c'est
 *   là aussi que je le compose.
 *
 * Un logement scellé n'est jamais dessiné à partir d'une couleur : tant que
 * le volet est fermé, il n'y a sous lui que des trous vides.
 */

import type { CSSProperties, JSX, ReactNode } from 'react';

import type { Attempt, RoomOptions } from '@mastommind/engine';

import { colourLabel } from '../anim/tokens.js';
import type { Draft } from '../lib/duel.js';
import { revelation, tempoAffichage } from '../lib/tempo.js';
import { Fiche, Marques, TitresVerdict } from './Fiche.js';
import type { Mesures } from './geometrie.js';

export interface SaisieRang {
  draft: Draft;
  cursor: number;
  full: boolean;
  touch: (column: number) => void;
  picked: number | null;
}

export interface LogementCode {
  /** Ce qu'il y a dans le logement : un code connu, une saisie, ou rien de lisible. */
  code: readonly number[] | null;
  saisie?: SaisieRang | undefined;
  /** Mon plateau seulement : le volet, fermé tant que le code est secret. */
  volet?: { texte: string; ouvert: boolean } | undefined;
}

export interface PlateauProps {
  qui: 'moi' | 'lui';
  label: string;
  /** Le haut du plateau : qui cherche quoi, et où il en est. */
  titre: ReactNode;
  etat: ReactNode;
  attempts: readonly Attempt[];
  allowed: number;
  options: RoomOptions;
  mesures: Mesures;
  /** Rang de la rangée qui vient d'arriver : elle se pose et s'allume. */
  latestIndex: number | null;
  /** Ligne gagnante : le code est tombé sur celle-ci. */
  crackedIndex: number | null;
  /** La rangée en cours de saisie (mon plateau, pendant la recherche). */
  saisie?: SaisieRang | undefined;
  /** La saisie est neutralisée (l'écran rattrape le serveur). */
  logement: LogementCode;
  style?: CSSProperties;
}

export function Plateau({
  qui,
  label,
  titre,
  etat,
  attempts,
  allowed,
  options,
  mesures,
  latestIndex,
  crackedIndex,
  saisie,
  logement,
  style,
}: PlateauProps): JSX.Element {
  const colonnes = options.colonnes;
  const used = attempts.length;
  const rangs = Array.from({ length: allowed }, (_, i) => i);
  const vars = {
    '--rh': `${String(mesures.rang)}px`,
    '--tr': `${String(mesures.trou)}px`,
    '--tg': `${String(mesures.ecart)}px`,
    '--pin': `${String(mesures.pin)}px`,
    '--cols': colonnes,
    width: mesures.largeur,
    ...style,
  } as CSSProperties;

  return (
    <section className={`plateau plateau--${qui}`} style={vars} data-colonnes={colonnes} aria-label={label}>
      <header className="plateau-tete">
        <h2>{titre}</h2>
        <p>{etat}</p>
      </header>
      <Logement colonnes={colonnes} logement={logement} />
      <ol className="rangs" aria-label={`Rangées de ${label.toLowerCase()}`}>
        {rangs.map((index) => {
          const attempt = attempts[index];
          if (attempt !== undefined) {
            const pose = index === latestIndex;
            // Les fiches tombent aux instants du tempo partagé ; le verdict
            // (`Marques`) prend la suite, puis les chiffres.
            const r = pose ? revelation(colonnes, tempoAffichage()) : null;
            return (
              <li
                key={`p${String(index)}`}
                className={`rang rang--joue${pose ? ' rang--pose' : ''}${crackedIndex === index ? ' rang--casse' : ''}`}
              >
                <span className="rang-num">{index + 1}</span>
                <span className="trous">
                  {attempt.guess.map((colour, column) => (
                    <span key={column} className="trou">
                      <Fiche
                        colour={colour}
                        label={`Colonne ${String(column + 1)}, ${colourLabel(colour)}`}
                        className={pose ? 'fiche--tombe' : ''}
                        style={r ? ({ '--at': `${String(r.pegsAt[column] ?? 0)}ms` } as CSSProperties) : undefined}
                      />
                    </span>
                  ))}
                </span>
                <Marques mark={attempt.mark} colonnes={colonnes} pose={pose} />
              </li>
            );
          }
          if (saisie !== undefined && index === used) {
            return (
              <li key="saisie" className="rang rang--courant">
                <span className="rang-num">{index + 1}</span>
                <TrousSaisie saisie={saisie} colonnes={colonnes} />
                <span className="rang-ici" aria-hidden="true">
                  votre rangée
                </span>
              </li>
            );
          }
          return (
            <li key={`f${String(index)}`} className="rang rang--futur" aria-hidden="true">
              <span className="rang-num" />
              <span className="trous">
                {Array.from({ length: colonnes }, (_, column) => (
                  <span key={column} className="trou" />
                ))}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function TrousSaisie({ saisie, colonnes }: { saisie: SaisieRang; colonnes: number }): JSX.Element {
  return (
    <span className="trous">
      {Array.from({ length: colonnes }, (_, column) => {
        const slot = saisie.draft[column] ?? null;
        const vise = column === saisie.cursor && !saisie.full;
        return (
          <button
            key={column}
            type="button"
            className={`trou trou--saisie${vise ? ' trou--vise' : ''}`}
            onClick={() => saisie.touch(column)}
            disabled={slot === null && saisie.picked === null}
            aria-label={`Colonne ${String(column + 1)}, ${colourLabel(slot)}${slot === null ? '' : ' — cliquez pour la retirer'}`}
          >
            {slot !== null && <Fiche key={slot} colour={slot} className="fiche--posee" label="" />}
          </button>
        );
      })}
    </span>
  );
}

function Logement({ colonnes, logement }: { colonnes: number; logement: LogementCode }): JSX.Element {
  const { code, saisie, volet } = logement;
  const ouvert = volet === undefined || volet.ouvert;
  return (
    <div className={`logement${volet ? ' logement--volet' : ''}${ouvert ? ' logement--ouvert' : ''}`}>
      {saisie !== undefined ? (
        <TrousSaisie saisie={saisie} colonnes={colonnes} />
      ) : (
        <span className="trous">
          {Array.from({ length: colonnes }, (_, column) => {
            const colour = ouvert ? (code?.[column] ?? null) : null;
            return (
              <span key={column} className="trou">
                {colour !== null && (
                  <Fiche
                    colour={colour}
                    label={`Colonne ${String(column + 1)}, ${colourLabel(colour)}`}
                    className={volet ? 'fiche--sort' : ''}
                    style={{ '--j': column } as CSSProperties}
                  />
                )}
              </span>
            );
          })}
        </span>
      )}
      {volet !== undefined && (
        <span className="volet-code" aria-hidden={ouvert}>
          {volet.texte}
        </span>
      )}
      <TitresVerdict />
    </div>
  );
}
