/**
 * Le pion de couleur. Le composant central du jeu.
 *
 * Un Mastermind qui ne se joue qu'à la teinte est injouable pour un daltonien,
 * et illisible en noir et blanc. Chaque index porte donc **trois** clés de
 * lecture indépendantes, et aucune n'est optionnelle :
 *
 *  1. une teinte,
 *  2. une **forme** distincte — cercle, losange, triangle, carré, étoile,
 *     hexagone, goutte, croix,
 *  3. un **nom français**, écrit sous le pion quand la place le permet, et
 *     toujours donné au lecteur d'écran.
 *
 * Le moteur, lui, ne connaît que des index (R4, D3) : tout ce fichier est du
 * client, et c'est ici que se gagne l'accessibilité de tout le jeu.
 *
 * Trois états, et rien d'autre : une couleur posée, un logement vide, un
 * logement scellé — le code de l'adversaire tant que la manche n'est pas finie
 * (R98). Le logement scellé n'est jamais dessiné à partir d'une couleur : il ne
 * peut donc rien laisser fuiter.
 */

import { useId, type CSSProperties } from 'react';

import { colourLabel, colourOf, type ShapeId } from '../anim/tokens.js';

/**
 * Géométrie des huit formes, dans un carré de 24.
 *
 * Toutes sont centrées sur (12, 12) et calibrées pour occuper une surface
 * visuelle voisine : sans ça, le triangle paraîtrait deux fois plus petit que
 * le carré et la lecture « à la forme » deviendrait une lecture « à la taille ».
 */
const SHAPE_PATH: Record<ShapeId, string> = {
  circle: 'M22 12A10 10 0 1 1 2 12a10 10 0 0 1 20 0Z',
  square: 'M4.4 4.4h15.2v15.2H4.4Z',
  diamond: 'M12 1.4 22.6 12 12 22.6 1.4 12Z',
  triangle: 'M12 2.2 22.2 20.4H1.8Z',
  star: 'M12 1.5 14.53 8.52 21.98 8.76 16.09 13.33 18.17 20.49 12 16.3 5.83 20.49 7.91 13.33 2.02 8.76 9.47 8.52Z',
  hexagon: 'M12 1.5 21.09 6.75 21.09 17.25 12 22.5 2.91 17.25 2.91 6.75Z',
  drop: 'M12 1.8c4.2 4.6 7.6 8.1 7.6 12.2a7.6 7.6 0 0 1-15.2 0c0-4.1 3.4-7.6 7.6-12.2Z',
  cross: 'M8.9 2.2h6.2v6.7h6.7v6.2h-6.7v6.7H8.9v-6.7H2.2V8.9h6.7Z',
};

export type ChipSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

/** Diamètre du logement, en pixels. */
const CHIP_PX: Record<ChipSize, number> = { xs: 18, sm: 24, md: 32, lg: 42, xl: 56 };

export interface ColourChipProps {
  /** Index de couleur (R4), ou `null` pour un logement vide. */
  colour: number | null;
  size?: ChipSize;
  /** Logement scellé : un code composé mais pas encore révélé (R98). */
  masked?: boolean;
  /** Pion mis en avant : couleur choisie dans la palette, colonne active. */
  selected?: boolean;
  /** Pion en retrait : historique ancien, couleur hors réserve. */
  dimmed?: boolean;
  /** Écrit le nom de la couleur sous le pion. */
  showName?: boolean;
  /** Affiche la touche du clavier qui pose cette couleur. */
  showKey?: boolean;
  /** Rend le pion cliquable. Sans lui, le pion est une image, pas un contrôle. */
  onClick?: () => void;
  disabled?: boolean;
  /** Remplace le libellé accessible calculé — pour dire « colonne 2, Cyan ». */
  label?: string;
  className?: string;
  style?: CSSProperties;
}

export function ColourChip({
  colour,
  size = 'md',
  masked = false,
  selected = false,
  dimmed = false,
  showName = false,
  showKey = false,
  onClick,
  disabled = false,
  label,
  className = '',
  style,
}: ColourChipProps) {
  const gradientId = useId();
  const px = CHIP_PX[size];
  const filled = colour !== null && !masked;
  const paint = filled ? colourOf(colour) : null;
  const text = label ?? colourLabel(colour, masked);

  const socketStyle: CSSProperties = {
    width: px,
    height: px,
    // Le logement est un renfoncement de verre : la teinte n'y apparaît qu'en
    // halo, pour que la forme reste la première chose qu'on lise.
    background:
      paint === null
        ? 'radial-gradient(120% 120% at 30% 22%, rgb(255 255 255 / 0.06), rgb(12 14 18 / 0.65))'
        : `radial-gradient(120% 120% at 30% 22%, ${paint.glow}, rgb(12 14 18 / 0.72))`,
    boxShadow:
      paint === null
        ? 'inset 0 1px 3px rgb(0 0 0 / 0.6), inset 0 0 0 1px rgb(207 214 221 / 0.14)'
        : `inset 0 1px 3px rgb(0 0 0 / 0.5), inset 0 0 0 1px ${paint.hue}, 0 0 ${String(Math.round(px / 2))}px -2px ${paint.glow}`,
    opacity: dimmed ? 0.42 : 1,
    ...style,
  };

  const body = (
    <>
      <span className="mm-socket" style={socketStyle}>
        {paint !== null && (
          <svg
            viewBox="0 0 24 24"
            className="mm-shape"
            width={Math.round(px * 0.62)}
            height={Math.round(px * 0.62)}
            aria-hidden="true"
            focusable="false"
          >
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={paint.hue} />
                <stop offset="100%" stopColor={paint.shade} />
              </linearGradient>
            </defs>
            <path
              d={SHAPE_PATH[paint.shape]}
              fill={`url(#${gradientId})`}
              stroke={paint.hue}
              strokeWidth={1.1}
              strokeLinejoin="round"
            />
          </svg>
        )}

        {masked && (
          <span className="mm-sealed" aria-hidden="true">
            ?
          </span>
        )}

        {selected && (
          <span
            className="mm-ring"
            aria-hidden="true"
            style={{ boxShadow: `0 0 0 2px ${paint?.hue ?? 'var(--neon)'}` }}
          />
        )}
      </span>

      {showKey && paint !== null && (
        <span className="mm-chip-key" aria-hidden="true">
          {paint.key}
        </span>
      )}

      {showName && (
        <span className="mm-chip-name" aria-hidden="true">
          {paint === null ? (masked ? 'scellé' : '—') : paint.name}
        </span>
      )}
    </>
  );

  if (onClick === undefined) {
    return (
      <span className={`mm-chip ${className}`} role="img" aria-label={text} title={text}>
        {body}
      </span>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={text}
      aria-pressed={selected}
      title={text}
      className={`mm-chip mm-chip-button ${className}`}
    >
      {body}
    </button>
  );
}

/**
 * La réserve de couleurs d'une partie : `0..couleurs-1`, dans l'ordre.
 *
 * Rendue ici plutôt que recomposée dans chaque écran, pour que la palette du
 * salon, celle de la composition et celle de la recherche soient littéralement
 * le même objet.
 */
export function ColourPalette({
  couleurs,
  size = 'md',
  showName = true,
  showKey = false,
  selected,
  onPick,
  disabled = false,
  className = '',
}: {
  couleurs: number;
  size?: ChipSize;
  showName?: boolean;
  showKey?: boolean;
  /** Couleur mise en avant, `null` si aucune. */
  selected?: number | null;
  /** Absent : la palette est une légende, pas un contrôle. */
  onPick?: (colour: number) => void;
  disabled?: boolean;
  className?: string;
}) {
  const colours = Array.from({ length: couleurs }, (_, index) => index);
  return (
    <div className={`mm-palette ${className}`} role="group" aria-label="Réserve de couleurs">
      {colours.map((colour) => (
        <ColourChip
          key={colour}
          colour={colour}
          size={size}
          showName={showName}
          showKey={showKey}
          selected={selected === colour}
          disabled={disabled}
          {...(onPick === undefined ? {} : { onClick: () => onPick(colour) })}
        />
      ))}
    </div>
  );
}
