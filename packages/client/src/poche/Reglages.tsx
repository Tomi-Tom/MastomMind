/**
 * La carte du match au téléphone : une ligne qui la résume, une feuille qui la
 * règle. Les six réglages sont les mêmes qu'ailleurs ; seuls les deux modes se
 * racontent autrement quand on joue à deux sur le même téléphone.
 */

import { useState, type JSX } from 'react';

import { countCodes, winThreshold, type GameMode, type RoomOptions } from '@mastommind/engine';

import {
  choiceBlockedBy,
  COLONNES_CHOICES,
  COULEURS_CHOICES,
  ESSAIS_CHOICES,
  formatCount,
  MANCHES_CHOICES,
  MODE_CHOICES,
  OPTION_COPY,
  type OptionChoice,
} from '../anim/tokens.js';
import { Feuille } from './Feuille.js';

const MODES_LOCAUX: readonly OptionChoice<GameMode>[] = [
  {
    value: 'simultane',
    label: 'À tour de rôle',
    note: 'Les deux codes d’abord, puis un essai chacun. Le premier qui casse le code prend la manche ; celui qui commence change à chaque manche.',
  },
  {
    value: 'alterne',
    label: 'Chacun son temps',
    note: 'L’un compose, l’autre cherche jusqu’au bout ; puis on échange. Le moins d’essais prend la manche.',
  },
];

export function nomDuMode(mode: GameMode, local: boolean): string {
  return (local ? MODES_LOCAUX : MODE_CHOICES).find((c) => c.value === mode)?.label ?? '';
}

export function Reglages({
  options,
  editable,
  local = false,
  onRegler,
}: {
  options: RoomOptions;
  editable: boolean;
  local?: boolean;
  onRegler: (patch: Partial<RoomOptions>) => void;
}): JSX.Element {
  const [ouvert, setOuvert] = useState(false);
  const seuil = winThreshold(options.manches);
  return (
    <>
      <button type="button" className="pk-carte" onClick={() => setOuvert(true)} aria-haspopup="dialog">
        <span>
          <b>{nomDuMode(options.mode, local)}</b>
          <span>
            {options.colonnes} fiches, {options.couleurs} couleurs, {options.essais} essais, match en {options.manches}
          </span>
        </span>
        <i>{editable ? 'Régler' : 'Lire'}</i>
      </button>
      {ouvert && (
        <Feuille titre="La carte du match" onFermer={() => setOuvert(false)}>
          <div className="pk-reglages">
            {!editable && <p className="pk-reglages-note">Réglée par l’hôte, figée au départ.</p>}
            <Choix
              titre={OPTION_COPY.mode.label}
              choix={local ? MODES_LOCAUX : MODE_CHOICES}
              valeur={options.mode}
              editable={editable}
              onPick={(mode) => onRegler({ mode })}
            />
            <Choix
              titre={OPTION_COPY.colonnes.label}
              choix={COLONNES_CHOICES}
              valeur={options.colonnes}
              editable={editable}
              onPick={(colonnes) => onRegler({ colonnes })}
            />
            <Choix
              titre={OPTION_COPY.couleurs.label}
              choix={COULEURS_CHOICES}
              valeur={options.couleurs}
              editable={editable}
              bloque={(v) => choiceBlockedBy('couleurs', v, options)}
              note={`${formatCount(countCodes(options))} codes possibles`}
              onPick={(couleurs) => onRegler({ couleurs })}
            />
            <Choix
              titre={OPTION_COPY.essais.label}
              choix={ESSAIS_CHOICES}
              valeur={options.essais}
              editable={editable}
              onPick={(essais) => onRegler({ essais })}
            />
            <Choix
              titre={OPTION_COPY.manches.label}
              choix={MANCHES_CHOICES}
              valeur={options.manches}
              editable={editable}
              note={`${String(seuil)} manche${seuil > 1 ? 's' : ''} pour gagner`}
              onPick={(manches) => onRegler({ manches })}
            />
            <label className="pk-doublons">
              <input
                type="checkbox"
                checked={options.doublons}
                disabled={!editable}
                onChange={() => onRegler({ doublons: !options.doublons })}
              />
              <span>
                <b>{OPTION_COPY.doublons.label}</b>
                {options.doublons
                  ? 'Un code peut répéter une couleur.'
                  : 'Toutes les couleurs d’un code sont différentes.'}
              </span>
            </label>
          </div>
        </Feuille>
      )}
    </>
  );
}

export function Choix<V extends string | number>({
  titre,
  choix,
  valeur,
  editable,
  note,
  bloque,
  onPick,
}: {
  titre: string;
  choix: readonly OptionChoice<V>[];
  valeur: V;
  editable: boolean;
  note?: string;
  bloque?: (v: V) => string | null;
  onPick: (v: V) => void;
}): JSX.Element {
  return (
    <fieldset className="pk-choix-reglage">
      <legend>{titre}</legend>
      <div role="radiogroup" aria-label={titre}>
        {choix.map((c) => (
          <button
            key={String(c.value)}
            type="button"
            role="radio"
            aria-checked={c.value === valeur}
            disabled={!editable || (bloque?.(c.value) ?? null) !== null}
            onClick={() => onPick(c.value)}
          >
            {c.label}
          </button>
        ))}
      </div>
      <small>{note ?? choix.find((c) => c.value === valeur)?.note}</small>
    </fieldset>
  );
}
