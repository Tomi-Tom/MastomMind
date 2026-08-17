/**
 * La réserve de couleurs, telle qu'on y pioche pendant la partie.
 *
 * Elle diffère de `ColourPalette` du salon sur un point qui compte : ici, une
 * couleur peut être **indisponible**. Sans doublon (R24), une couleur déjà
 * posée dans la suite en cours ne peut plus l'être ; on la grise et on le dit
 * dans son libellé, au lieu de laisser le joueur cliquer et le serveur refuser.
 *
 * La touche du clavier est affichée sur chaque pion : un jeu de déduction se
 * joue vite, à deux mains, et personne ne devine que `3` pose l'ambre.
 */

import type { ChipSize } from './ColourChip.js';
import { colourLabel } from '../anim/tokens.js';
import { ColourChip } from './ColourChip.js';

export interface PaletteProps {
  /** Taille de la réserve : les index `0..couleurs-1` (R4). */
  couleurs: number;
  /** Couleur mise en avant, `null` si aucune. */
  selected?: number | null;
  onPick: (colour: number) => void;
  disabled?: boolean;
  /** Couleurs déjà posées, indisponibles quand les doublons sont interdits (R24). */
  spent?: readonly number[];
  size?: ChipSize;
  /** Affiche la touche du clavier sur chaque pion. */
  showKeys?: boolean;
  className?: string;
}

export function Palette({
  couleurs,
  selected = null,
  onPick,
  disabled = false,
  spent = [],
  size = 'lg',
  showKeys = true,
  className = '',
}: PaletteProps) {
  const colours = Array.from({ length: Math.max(0, couleurs) }, (_, index) => index);

  return (
    <div
      // Le jour se resserre au téléphone : six pions de 44 px et leur nom ne
      // tiennent sur une rangée de 390 px qu'à cette condition, et une réserve
      // qui se casse en 5 + 1 se lit comme deux groupes qui n'existent pas.
      className={`flex flex-wrap items-start justify-center gap-1 sm:gap-1.5 ${className}`}
      role="group"
      aria-label="Réserve de couleurs"
    >
      {colours.map((colour) => {
        const used = spent.includes(colour);
        return (
          <ColourChip
            key={colour}
            colour={colour}
            size={size}
            showName
            showKey={showKeys}
            selected={selected === colour}
            dimmed={used}
            disabled={disabled || used}
            onClick={() => onPick(colour)}
            label={used ? `${colourLabel(colour)}, déjà posée` : colourLabel(colour)}
          />
        );
      })}
    </div>
  );
}
