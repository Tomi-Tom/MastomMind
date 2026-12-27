/**
 * Les petites pièces du jeu de voyage : la tête de pion, et le verdict.
 *
 * La tête de pion est en bakélite mate, colorée dans la masse, avec son
 * emblème en relief. La couleur n'est jamais seule : forme, nom (lecteur
 * d'écran, réserve, tableau des arrivées) et touche du clavier (réserve).
 *
 * Le verdict, ce sont des pions noirs (bonne couleur, bonne place) et blancs
 * (bonne couleur, mauvaise place), groupés à part et triés — jamais alignés
 * sur les colonnes (R33) — puis deux chiffres francs, chacun sous son titre
 * (`TitresVerdict`) : « bien placés », « mal placés ». Un zéro n'est pas une
 * pastille : on ne voit de loin que ce qui compte.
 */

import type { CSSProperties, JSX } from 'react';

import { PACE, type Mark } from '@mastommind/engine';

import { colourLabel, colourOf } from '../anim/tokens.js';
import { SHAPE_PATH } from '../components/formes.js';
import { markCounts, markSentence, pegsOf } from '../lib/duel.js';
import { revelation, tempoAffichage } from '../lib/tempo.js';

export function Fiche({
  colour,
  label,
  className = '',
  style,
}: {
  colour: number;
  label?: string | undefined;
  className?: string;
  style?: CSSProperties;
}): JSX.Element {
  const c = colourOf(colour);
  return (
    <span
      className={`fiche ${className}`}
      style={{ '--c': c.hue, '--cs': c.shade, '--ic': c.ink, ...style } as CSSProperties}
      {...(label === ''
        ? { 'aria-hidden': true }
        : { role: 'img', 'aria-label': label ?? colourLabel(colour) })}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d={SHAPE_PATH[c.shape]} />
      </svg>
    </span>
  );
}

/**
 * Le verdict d'une rangée : pions triés, puis les deux nombres.
 *
 * Quand la rangée vient d'être jouée (`pose`), chaque pion noir ou blanc et les
 * deux palettes chiffrées prennent leur instant au tempo partagé du moteur
 * (`revealSchedule`) : les fiches de la rangée d'abord, les pions ensuite, les
 * chiffres en dernier, à `countAt`. Le CSS lit `--at` et ne calcule rien.
 */
export function Marques({
  mark,
  colonnes,
  pose = false,
}: {
  mark: Mark | null;
  colonnes: number;
  /** La rangée vient d'être jouée : les pions tombent un à un, puis les chiffres. */
  pose?: boolean;
}): JSX.Element {
  const pegs = mark === null ? Array.from({ length: colonnes }, () => 'none' as const) : pegsOf(mark, colonnes);
  const colonnesPins = Math.ceil(Math.max(1, colonnes) / 2);
  const counts = mark === null ? null : markCounts(mark, colonnes);
  const r = pose ? revelation(colonnes, tempoAffichage()) : null;
  const ms = (value: number | undefined): string => `${String(value ?? 0)}ms`;
  return (
    <span
      className={`marques${pose ? ' marques--pose' : ''}`}
      role="img"
      aria-label={mark === null ? 'pas encore jouée' : markSentence(mark, colonnes)}
      style={{ '--mc': colonnesPins, '--nc': colonnes } as CSSProperties}
    >
      <span className="marques-pins" aria-hidden="true">
        {pegs.map((kind, i) => (
          <span
            key={i}
            className={`pin${mark === null ? '' : kind === 'exact' ? ' pin--noire' : kind === 'colour' ? ' pin--blanche' : ' pin--vide'}`}
            style={{ '--at': ms(r?.marksAt[i]) } as CSSProperties}
          />
        ))}
      </span>
      {counts !== null && (
        <span
          className="compte"
          aria-hidden="true"
          style={{ '--at': ms(r?.countAt), '--pop': ms(r?.countPopMs ?? PACE.countPopMs) } as CSSProperties}
        >
          <b className="compte-noir" data-nul={counts.exact === 0 ? '' : undefined}>
            {counts.exact}
          </b>
          <b className="compte-blanc" data-nul={counts.colour === 0 ? '' : undefined}>
            {counts.colour}
          </b>
        </span>
      )}
    </span>
  );
}

/** Les titres des deux chiffres du verdict : ils se passent de légende. */
export function TitresVerdict(): JSX.Element {
  return (
    <span className="titres-verdict" aria-hidden="true">
      <span>
        bien
        <br />
        placés
      </span>
      <span>
        mal
        <br />
        placés
      </span>
    </span>
  );
}
