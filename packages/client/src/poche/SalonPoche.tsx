/**
 * Le salon au téléphone : le code en grand, qui est là, et le départ.
 *
 * Inviter ouvre la feuille de partage du téléphone. Les réglages tiennent en
 * une ligne : on les lit d'un coup d'œil, on les change dans leur feuille.
 */

import { bruitages, LienArcade } from '@tombp/arcade';
import { useEffect, type JSX } from 'react';

import { DEFAULT_BOT_LEVEL, type PlayerInfo, type RoomOptions, type RoomView } from '@mastommind/engine';

import { applyOption, BOT_LEVEL_CHOICES } from '../anim/tokens.js';
import { addBot, chooseSeat, leaveTable, removeBot, setBotLevel, startGame, updateOptions } from '../lib/actions.js';
import { invitationLink } from '../lib/router.js';
import { selectMe, useStore } from '../lib/store.js';
import { vibrer } from '../lib/telephone.js';
import { Carnet } from '../train/Carnet.js';
import { texturesHall } from '../train/textures.js';
import { Enseigne } from './Enseigne.js';
import { Choix, Reglages } from './Reglages.js';

export function SalonPoche({ room }: { room: RoomView }): JSX.Element {
  const playerId = useStore((state) => state.playerId);
  const pushNotice = useStore((state) => state.pushNotice);
  const hote = selectMe({ room, playerId })?.isHost ?? false;
  const complet = room.players.length === room.minPlayers;
  useEffect(() => texturesHall(), []);

  const regler = (patch: Partial<RoomOptions>) => {
    const suite = applyOption(room.options, patch);
    if (suite.correction !== null) pushNotice(suite.correction);
    void updateOptions(suite.options);
  };

  const inviter = async () => {
    const url = invitationLink(room.code, location.origin);
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: 'MastomMind', text: `Rejoins ma table MastomMind, code ${room.code}`, url });
        return;
      } catch (error) {
        // Feuille refermée sans partager : rien à ajouter.
        if (error instanceof DOMException && error.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      pushNotice('Lien d’invitation copié');
    } catch {
      pushNotice(`Partagez le code ${room.code}`);
    }
  };

  return (
    <div className="pk pk-salon">
      <header className="pk-barre">
        <LienArcade id="TBP-004" className="plaque plaque--arcade" />
        <Carnet
          poche
          actions={
            <button type="button" className="carnet-action" onClick={() => void leaveTable()}>
              Quitter la table
            </button>
          }
        />
      </header>

      <main className="pk-tableau">
        <div className="pk-code-table">
          <p className="pk-tableau-sous">Code de la table</p>
          <Enseigne texte={room.code} max={64} delai={100} pas={90} label={`Code de la table : ${room.code}`} />
          <button type="button" className="pk-outil pk-inviter" onClick={() => void inviter()}>
            Inviter<span className="pk-inviter-qui"> quelqu’un</span>
          </button>
        </div>
        <div className="pk-places" role="group" aria-label="Les deux places">
          {Array.from({ length: room.maxPlayers }, (_, seat) => (
            <Place
              key={seat}
              seat={seat}
              joueur={room.players.find((p) => p.seat === seat)}
              moi={playerId}
              hote={hote}
            />
          ))}
        </div>
        <Reglages options={room.options} editable={hote} onRegler={regler} />
      </main>

      <div className="pk-guichet">
        <div className={`pk-fente${complet ? ' est-prete' : ''}`}>
          <p role="status">
            {complet
              ? hote
                ? 'Tout le monde est à bord'
                : 'Tout est prêt : l’hôte donne le départ'
              : hote
                ? 'Il manque un voyageur : invitez, ou posez un robot'
                : 'En attente d’un second voyageur'}
          </p>
        </div>
        {hote && (
          <button
            type="button"
            className={`pk-composteur${complet ? ' est-pret' : ''}`}
            disabled={!complet}
            onClick={() => {
              bruitages.claque();
              vibrer([14, 40, 22]);
              void startGame();
            }}
          >
            Donner le départ
          </button>
        )}
      </div>
    </div>
  );
}

function Place({
  seat,
  joueur,
  moi,
  hote,
}: {
  seat: number;
  joueur: PlayerInfo | undefined;
  moi: string | null;
  hote: boolean;
}): JSX.Element {
  if (joueur === undefined) {
    return (
      <div className="pk-siege est-libre">
        <b>Place libre</b>
        {hote ? (
          <button type="button" className="pk-outil" onClick={() => void addBot(seat)}>
            Mettre un robot
          </button>
        ) : (
          <button type="button" className="pk-outil" onClick={() => void chooseSeat(seat)}>
            Changer de place
          </button>
        )}
      </div>
    );
  }
  const cestMoi = joueur.id === moi;
  const niveau = joueur.botLevel ?? DEFAULT_BOT_LEVEL;
  return (
    <div className="pk-siege">
      <b>
        {joueur.name}
        {cestMoi && ' (vous)'}
      </b>
      <span>
        {[joueur.isHost && 'hôte', joueur.isBot && 'robot', !joueur.connected && !joueur.isBot && 'absent']
          .filter(Boolean)
          .join(', ')}
      </span>
      {joueur.isBot && hote && (
        <button type="button" className="pk-outil" onClick={() => void removeBot(seat)}>
          Retirer<span className="sr-only"> le robot</span>
        </button>
      )}
      {!cestMoi && !joueur.isBot && (
        <button type="button" className="pk-outil" onClick={() => void chooseSeat(seat)}>
          Échanger<span className="sr-only"> nos places</span>
        </button>
      )}
      {joueur.isBot && (
        <Choix
          titre="Niveau du robot"
          choix={BOT_LEVEL_CHOICES}
          valeur={niveau}
          editable={hote}
          onPick={(v) => {
            if (v !== niveau) void setBotLevel(v, seat);
          }}
        />
      )}
    </div>
  );
}
