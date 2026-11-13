/**
 * Le salon, dans le wagon-restaurant encore à quai.
 *
 * Même wagon, même table, mêmes places que pendant la partie : mon plateau
 * attend à gauche (il a déjà la taille du match réglé), la réserve de fiches
 * sur son présentoir, le chevalet porte le code de la table, et la
 * poinçonneuse donne le départ. À droite, là où l'adversaire posera son
 * plateau, la carte du wagon-restaurant : les places réservées et les six
 * réglages du match (R15), que l'hôte coche et que l'invité lit.
 *
 * Par la fenêtre, le quai de la gare de l'Est : le train n'est pas parti.
 */

import { useState, type CSSProperties, type JSX, type ReactNode } from 'react';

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
  colourOf,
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
import { mesures, PLATEAU_MOI } from './geometrie.js';
import { Palettes } from './Palettes.js';
import { Plateau } from './Plateau.js';
import { Wagon } from './Wagon.js';

export function SalonTrain({ room }: { room: RoomView }): JSX.Element {
  const playerId = useStore((state) => state.playerId);
  const pushNotice = useStore((state) => state.pushNotice);
  const me = selectMe({ room, playerId });
  const isHost = me?.isHost ?? false;
  const options = room.options;
  const canStart = room.players.length === room.minPlayers;
  const autre = room.players.find((p) => p.id !== playerId);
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
      <p className="tag tag--moi">
        Votre plateau : <b>{options.essais} rangées</b> de {options.colonnes} fiches
      </p>
      <Plateau
        qui="moi"
        label="Votre plateau, prêt pour le match"
        attempts={[]}
        allowed={options.essais}
        options={options}
        mesures={mesures(options.essais, options.colonnes)}
        latestIndex={null}
        crackedIndex={null}
        logement={{
          code: null,
          volet: { texte: autre ? `CODE DE ${autre.name.toUpperCase().slice(0, 12)}` : 'CODE ADVERSE', ouvert: false },
          legende: 'Caché jusqu’à la fin de la manche',
        }}
        style={{ left: PLATEAU_MOI.x, top: PLATEAU_MOI.y }}
      />

      <div className="reserve reserve--apercu" role="group" aria-label="La réserve du match" style={{ '--n': options.couleurs } as CSSProperties}>
        {Array.from({ length: options.couleurs }, (_, c) => (
          <span key={c} className="choix">
            <Fiche colour={c} />
            <span className="choix-nom">{colourOf(c).name}</span>
            <kbd>{c + 1}</kbd>
          </span>
        ))}
      </div>

      <div className="chevalet chevalet--salon" role="group" aria-label={`Table ${room.code}`}>
        <div className="chevalet-t">TABLE RÉSERVÉE</div>
        <Palettes texte={room.code} className="vl-code" delai={150} pas={90} label={`Code de la table : ${room.code}`} />
        <div className="chevalet-boutons">
          <button type="button" className="bouton-nappe" onClick={() => void copier()}>
            {copie ? 'Lien copié' : 'Copier l’invitation'}
          </button>
        </div>
      </div>
      <p className="consigne" role="status">
        {isHost
          ? canStart
            ? (
                <>
                  Tout le monde est à bord : <em>donnez le départ</em>.
                </>
              )
            : (
                <>
                  Il manque un voyageur : <em>invitez</em>, ou installez un robot.
                </>
              )
          : canStart
            ? 'Tout est prêt : l’hôte va donner le départ.'
            : 'En attente d’un second voyageur…'}
      </p>
      <button
        type="button"
        className={`poincon${isHost && canStart ? ' poincon--pret' : ''}`}
        disabled={!isHost || !canStart}
        onClick={() => void startGame()}
        aria-label={isHost ? 'Lancer le match' : 'En attente du départ'}
      >
        <span className="poincon-corps" />
        <span className="poincon-lib">{isHost ? 'Départ' : 'En attente'}</span>
        <span className="poincon-sous">{isHost ? (canStart ? 'lancer le match' : 'il manque un voyageur') : 'du départ'}</span>
        <span className="poincon-dent" aria-hidden="true" />
      </button>

      <section className="carte" aria-label="La carte du wagon-restaurant">
        <header className="carte-tete">
          <span className="carte-cie">Wagon-restaurant</span>
          <h2>La carte du match</h2>
          <span className="carte-qui">{isHost ? 'vous réglez la partie' : 'réglée par l’hôte'}</span>
        </header>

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
        <p className="carte-total">
          <span>Codes possibles</span>
          <b>{formatCount(countCodes(options))}</b>
          <span>en {options.essais} essais</span>
        </p>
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
