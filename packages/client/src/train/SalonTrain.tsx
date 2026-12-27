/**
 * Le salon, dans le wagon-restaurant encore à quai.
 *
 * Même wagon, même nappe que pendant la partie. À gauche, tout ce qui mène au
 * départ : le code de la table, les deux places, la poinçonneuse. À droite, la
 * carte du wagon-restaurant : les six réglages du match (R15), que l'hôte coche
 * et que l'invité lit.
 *
 * Par la fenêtre, le quai de la gare de l'Est : le train n'est pas parti.
 */

import { useState, type JSX, type ReactNode } from 'react';

import {
  countCodes,
  DEFAULT_BOT_LEVEL,
  winThreshold,
  type PlayerInfo,
  type RoomOptions,
  type RoomView,
} from '@mastommind/engine';

import {
  applyOption,
  BOT_LEVEL_CHOICES,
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
import { addBot, chooseSeat, leaveTable, removeBot, setBotLevel, startGame, updateOptions } from '../lib/actions.js';
import { invitationLink } from '../lib/router.js';
import { selectMe, useStore } from '../lib/store.js';
import { Carnet } from './Carnet.js';
import { Fiche } from './Fiche.js';
import { Palettes } from './Palettes.js';
import { Wagon } from './Wagon.js';

export function SalonTrain({ room }: { room: RoomView }): JSX.Element {
  const playerId = useStore((state) => state.playerId);
  const pushNotice = useStore((state) => state.pushNotice);
  const me = selectMe({ room, playerId });
  const isHost = me?.isHost ?? false;
  const options = room.options;
  const canStart = room.players.length === room.minPlayers;
  const [copie, setCopie] = useState(false);

  const set = (patch: Partial<RoomOptions>) => {
    const update = applyOption(options, patch);
    if (update.correction !== null) pushNotice(update.correction);
    void updateOptions(update.options);
  };

  const copier = async () => {
    const lien = invitationLink(room.code, location.origin);
    try {
      await navigator.clipboard.writeText(lien);
      setCopie(true);
      pushNotice('Lien d’invitation copié');
      setTimeout(() => setCopie(false), 2400);
    } catch {
      pushNotice(`Partagez le code ${room.code}`);
    }
  };

  return (
    <Wagon roule={false} label="Le salon : le wagon-restaurant, à quai">
      <div className="salon-depart">
        <section className="chevalet chevalet--salon" aria-label={`Table ${room.code}`}>
          <p>Code de la table</p>
          <Palettes texte={room.code} className="vl-code" delai={150} pas={90} label={`Code de la table : ${room.code}`} />
          <button type="button" className="bouton-nappe" onClick={() => void copier()}>
            {copie ? 'Lien copié' : 'Copier l’invitation'}
          </button>
        </section>

        <div className="carte-places" role="group" aria-label="Les places réservées">
          {Array.from({ length: room.maxPlayers }, (_, seat) => (
            <Place
              key={seat}
              seat={seat}
              player={room.players.find((p) => p.seat === seat)}
              playerId={playerId}
              isHost={isHost}
            />
          ))}
        </div>

        <button
          type="button"
          className={`poincon${isHost && canStart ? ' poincon--pret' : ''}`}
          disabled={!isHost || !canStart}
          onClick={() => void startGame()}
          aria-label={isHost ? 'Lancer le match' : 'En attente du départ'}
        >
          <span className="poincon-corps" />
          <span className="poincon-lib">{isHost ? 'Donner le départ' : 'En attente'}</span>
          <span className="poincon-sous" role="status">
            {canStart
              ? isHost
                ? 'tout le monde est à bord'
                : 'l’hôte va donner le départ'
              : isHost
                ? 'il manque un voyageur : invitez, ou prenez un robot'
                : 'il manque un second voyageur'}
          </span>
        </button>
      </div>

      <section className="carte" aria-label="La carte du wagon-restaurant">
        <header className="carte-tete">
          <h2>La carte du match</h2>
          <span className="carte-qui">{isHost ? 'vous réglez la partie' : 'réglée par l’hôte'}</span>
        </header>

        <Choix
          titre={OPTION_COPY.mode.label}
          choix={MODE_CHOICES}
          valeur={options.mode}
          editable={isHost}
          onPick={(mode) => set({ mode })}
          large
        />
        <div className="carte-grille">
          <Choix
            titre={OPTION_COPY.manches.label}
            choix={MANCHES_CHOICES}
            valeur={options.manches}
            editable={isHost}
            onPick={(manches) => set({ manches })}
            note={`${String(winThreshold(options.manches))} manche${winThreshold(options.manches) > 1 ? 's' : ''} pour gagner`}
          />
          <Choix
            titre={OPTION_COPY.essais.label}
            choix={ESSAIS_CHOICES}
            valeur={options.essais}
            editable={isHost}
            onPick={(essais) => set({ essais })}
          />
          <Choix
            titre={OPTION_COPY.colonnes.label}
            choix={COLONNES_CHOICES}
            valeur={options.colonnes}
            editable={isHost}
            onPick={(colonnes) => set({ colonnes })}
          />
          <Choix
            titre={OPTION_COPY.couleurs.label}
            choix={COULEURS_CHOICES}
            valeur={options.couleurs}
            editable={isHost}
            onPick={(couleurs) => set({ couleurs })}
            bloque={(v) => choiceBlockedBy('couleurs', v, options)}
          />
        </div>
        <label className={`carte-doublons${options.doublons ? ' est-coche' : ''}`}>
          <input
            type="checkbox"
            checked={options.doublons}
            disabled={!isHost}
            onChange={() => set({ doublons: !options.doublons })}
          />
          <span className="carte-case" aria-hidden="true" />
          <span>
            <b>{OPTION_COPY.doublons.label}</b>
            <small>
              {options.doublons
                ? OPTION_COPY.doublons.hint
                : 'Toutes les couleurs d’un code sont différentes : la réserve ne peut pas être plus petite que le code.'}
            </small>
          </span>
        </label>
        <div className="carte-total">
          <span className="carte-fiches" role="group" aria-label="Les couleurs du match">
            {Array.from({ length: options.couleurs }, (_, c) => (
              <Fiche key={c} colour={c} />
            ))}
          </span>
          <p>
            <b>{formatCount(countCodes(options))}</b> codes possibles, en {options.essais} essais
          </p>
        </div>
      </section>

      <Carnet
        className="table-carnet"
        actions={
          <button type="button" className="carnet-action" onClick={() => void leaveTable()}>
            Quitter la table
          </button>
        }
      />
    </Wagon>
  );
}

function Place({
  seat,
  player,
  playerId,
  isHost,
}: {
  seat: number;
  player: PlayerInfo | undefined;
  playerId: string | null;
  isHost: boolean;
}): JSX.Element {
  if (player === undefined) {
    return (
      <div className="place place--libre">
        <span className="place-num">{seat + 1}</span>
        <span className="place-nom">Place libre</span>
        <span className="place-actions">
          <button type="button" className="bouton-carte" onClick={() => void chooseSeat(seat)}>
            Prendre la place
          </button>
          {isHost && (
            <button type="button" className="bouton-carte bouton-carte--fort" onClick={() => void addBot(seat)}>
              + Robot
            </button>
          )}
        </span>
      </div>
    );
  }
  const isMe = player.id === playerId;
  return (
    <div className={`place${isMe ? ' place--moi' : ''}${player.isBot ? ' place--robot' : ''}`}>
      <span className="place-num">{seat + 1}</span>
      <span className="place-nom">
        {player.name}
        {isMe && <small> (vous)</small>}
      </span>
      <span className="place-actions">
        {player.isHost && <Badge>Hôte</Badge>}
        {player.isBot && <Badge>Robot</Badge>}
        {!player.connected && !player.isBot && <Badge alerte>Absent</Badge>}
        {player.isBot && isHost && (
          <button type="button" className="bouton-carte" onClick={() => void removeBot(seat)} aria-label="Retirer le robot">
            ×
          </button>
        )}
        {!isMe && !player.isBot && (
          <button type="button" className="bouton-carte" onClick={() => void chooseSeat(seat)}>
            Échanger
          </button>
        )}
      </span>
      {player.isBot && <NiveauRobot seat={seat} level={player.botLevel ?? DEFAULT_BOT_LEVEL} editable={isHost} />}
    </div>
  );
}

/**
 * Le niveau du robot, au menu de la carte : Débutant, Joueur, Redoutable.
 * L'hôte le change (`room:bot-level`) ; l'invité le lit.
 */
function NiveauRobot({
  seat,
  level,
  editable,
}: {
  seat: number;
  level: NonNullable<PlayerInfo['botLevel']>;
  editable: boolean;
}): JSX.Element {
  const actif = BOT_LEVEL_CHOICES.find((c) => c.value === level);
  return (
    <div className="place-niveau">
      <div className="carte-options carte-options--niveau" role="radiogroup" aria-label="Niveau du robot">
        {BOT_LEVEL_CHOICES.map((c) => (
          <button
            key={c.value}
            type="button"
            role="radio"
            aria-checked={c.value === level}
            disabled={!editable}
            title={c.note ?? undefined}
            onClick={() => {
              if (c.value !== level) void setBotLevel(c.value, seat);
            }}
          >
            {c.label}
          </button>
        ))}
      </div>
      <small className="carte-note">{actif?.note}</small>
    </div>
  );
}

function Badge({ children, alerte = false }: { children: ReactNode; alerte?: boolean }): JSX.Element {
  return <span className={`badge${alerte ? ' badge--alerte' : ''}`}>{children}</span>;
}

function Choix<V extends string | number>({
  titre,
  choix,
  valeur,
  editable,
  onPick,
  note,
  bloque,
  large = false,
}: {
  titre: string;
  choix: readonly OptionChoice<V>[];
  valeur: V;
  editable: boolean;
  onPick: (v: V) => void;
  note?: string;
  bloque?: (v: V) => string | null;
  large?: boolean;
}): JSX.Element {
  const actif = choix.find((c) => c.value === valeur);
  return (
    <fieldset className={`carte-choix${large ? ' carte-choix--large' : ''}`}>
      <legend>{titre}</legend>
      <div className="carte-options" role="radiogroup" aria-label={titre}>
        {choix.map((c) => {
          const raison = bloque?.(c.value) ?? null;
          return (
            <button
              key={String(c.value)}
              type="button"
              role="radio"
              aria-checked={c.value === valeur}
              disabled={!editable || raison !== null}
              title={raison ?? c.note ?? undefined}
              onClick={() => onPick(c.value)}
            >
              {c.label}
            </button>
          );
        })}
      </div>
      <small className="carte-note">{large ? actif?.note : (note ?? actif?.note ?? ' ')}</small>
    </fieldset>
  );
}
