/**
 * À deux sur un seul téléphone.
 *
 * Le moteur tourne dans la page : ni salon, ni serveur, ni réseau. La table est
 * celle du jeu en ligne ; ce qui change, c'est qui la tient. Le seul secret est
 * le code qu'on compose : il a son écran de passage, qui ne s'ouvre que d'un
 * geste, et qui se referme si l'on quitte la page ou si l'on tourne le
 * téléphone. Tout le reste est public, donc rien ne ralentit la recherche.
 */

import { bruitages } from '@tombp/arcade';
import { useCallback, useEffect, useMemo, useRef, useState, type JSX } from 'react';

import { createSeededRng, crackedIn, opponentOf, sanitizeOptions, type RoomOptions } from '@mastommind/engine';

import { applyOption } from '../anim/tokens.js';
import { loadName, MAX_NAME_LENGTH } from '../lib/identity.js';
import {
  chargerPartie,
  chargerReglages,
  envoiLocal,
  idLocal,
  joueurAttendu,
  jouerLocal,
  nouvellePartie,
  oublierPartie,
  sauverPartie,
  sauverReglages,
  type CoupLocal,
  type PartieLocale,
} from '../lib/local.js';
import { createSyncQueue } from '../lib/queue.js';
import { goHome } from '../lib/router.js';
import { useStore } from '../lib/store.js';
import { useEcranAllume, vibrer } from '../lib/telephone.js';
import { tempoAffichage } from '../lib/tempo.js';
import { Carnet } from '../train/Carnet.js';
import { texturesHall, texturesWagon } from '../train/textures.js';
import type { Commandes } from './commandes.js';
import { Enseigne } from './Enseigne.js';
import { Reglages } from './Reglages.js';
import { TablePoche } from './TablePoche.js';

export function Local(): JSX.Element {
  const [partie, setPartie] = useState<PartieLocale | null>(chargerPartie);
  const courante = useRef(partie);
  const rng = useMemo(() => createSeededRng(crypto.getRandomValues(new Uint32Array(1))[0] ?? Date.now()), []);
  const queue = useMemo(() => {
    const store = useStore.getState();
    return createSyncQueue(
      { applyState: store.applyState, playBeat: store.playBeat, setSyncing: store.setSyncing },
      { tempo: tempoAffichage() },
    );
  }, []);

  useEffect(() => {
    texturesHall();
    texturesWagon();
    // Le réseau peut partir après : les caractères de la table se chargent tout de suite.
    for (const graisse of [600, 700]) void document.fonts?.load(`${String(graisse)} 20px Antonio`);
    useStore.getState().reset();
    useStore.getState().setPlayerId(idLocal(0));
    // Une partie reprise s'affiche telle quelle : aucun évènement à rejouer.
    if (courante.current !== null) queue.push(envoiLocal(courante.current, [], Date.now()));
    return () => {
      queue.clear();
      useStore.getState().reset();
    };
  }, [queue]);

  const poser = useCallback((suite: PartieLocale) => {
    courante.current = suite;
    setPartie(suite);
    sauverPartie(suite);
  }, []);

  const coup = useCallback(
    (action: CoupLocal): boolean => {
      if (courante.current === null) return false;
      try {
        const { partie: suite, events } = jouerLocal(courante.current, action, rng);
        poser(suite);
        queue.push(envoiLocal(suite, events, Date.now()));
        return true;
      } catch (error) {
        useStore.getState().pushNotice(error instanceof Error ? error.message : 'Coup impossible', 'error');
        return false;
      }
    },
    [poser, queue, rng],
  );

  const commencer = useCallback(
    (noms: [string, string], options: RoomOptions) => {
      const neuve = nouvellePartie(noms, options, rng);
      queue.clear();
      useStore.getState().reset();
      poser(neuve);
      queue.push(envoiLocal(neuve, [], Date.now()));
    },
    [poser, queue, rng],
  );

  const commandes = useMemo<Commandes>(
    () => ({
      proposer: (code) => Promise.resolve(coup({ type: 'guess', guess: code })),
      sceller: async (code) => {
        // Le billet finit d'entrer dans la fente avant que l'écran se ferme.
        await new Promise((resolve) => setTimeout(resolve, 260));
        return coup({ type: 'submit-code', code });
      },
      enchainer: () => void coup({ type: 'ready' }),
      rejouer: () => {
        const p = courante.current;
        if (p !== null) commencer(p.noms, p.state.options);
      },
      quitter: () => {
        oublierPartie();
        goHome();
      },
      abandonner: () => undefined,
      reclamer: () => undefined,
    }),
    [coup, commencer],
  );

  const enJeu = partie !== null && partie.state.phase !== 'match-over';
  useEcranAllume(enJeu);

  if (partie === null) return <Preparation onDepart={commencer} />;
  return <TableLocale partie={partie} commandes={commandes} />;
}

function TableLocale({ partie, commandes }: { partie: PartieLocale; commandes: Commandes }): JSX.Element | null {
  const room = useStore((state) => state.room);
  const game = useStore((state) => state.game);
  const syncing = useStore((state) => state.syncing);
  const beat = useStore((state) => state.beat);
  const attendu = joueurAttendu(partie);
  const compose = partie.state.phase === 'composing' && attendu !== null;
  const cle = compose ? `${String(partie.state.round)}-${String(partie.state.leg)}-${String(attendu)}` : '';
  /** Le passage qu'on a ouvert d'un geste ; n'importe quel autre reste fermé. */
  const [ouvert, setOuvert] = useState('');

  useEffect(() => {
    if (ouvert === '') return;
    const refermer = () => setOuvert('');
    const surVue = () => {
      if (document.visibilityState === 'hidden') refermer();
    };
    const sens = window.matchMedia('(orientation: portrait)');
    document.addEventListener('visibilitychange', surVue);
    window.addEventListener('pagehide', refermer);
    sens.addEventListener('change', refermer);
    return () => {
      document.removeEventListener('visibilitychange', surVue);
      window.removeEventListener('pagehide', refermer);
      sens.removeEventListener('change', refermer);
    };
  }, [ouvert]);

  // Le dernier verdict finit de se lire avant que le passage couvre la table.
  const verdictEnCours = syncing && partie.state.leg === 1 && beat?.event.type !== 'round-started';
  if (compose && ouvert !== cle && !verdictEnCours) {
    return <Passage key={cle} partie={partie} seat={attendu} onOuvrir={() => setOuvert(cle)} onQuitter={commandes.quitter} />;
  }
  if (room === null || game === null) return null;
  return <TablePoche room={room} game={game} commandes={commandes} local />;
}

/** « Passez le téléphone à Léa » : rien ne s'ouvre sans un geste de sa part. */
function Passage({
  partie,
  seat,
  onOuvrir,
  onQuitter,
}: {
  partie: PartieLocale;
  seat: number;
  onOuvrir: () => void;
  onQuitter: () => void;
}): JSX.Element {
  const nom = partie.noms[seat] ?? '';
  const autre = partie.noms[opponentOf(seat)] ?? '';
  // Le bouton est là où l'on vient de sceller : un double appui ne doit pas
  // ouvrir l'écran de l'autre.
  const [pret, setPret] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setPret(true), 700);
    return () => clearTimeout(id);
  }, []);
  const essais = partie.state.leg === 1 ? crackedIn(partie.state, seat) : null;
  const plafond = partie.state.leg === 1 && essais !== null ? ` ${autre} aura ${String(essais)} essai${essais > 1 ? 's' : ''} pour faire aussi bien.` : '';

  return (
    <div className="pk pk-passage">
      <header className="pk-barre">
        <span className="pk-passage-manche">
          Manche {partie.state.round}, {partie.noms[0]} {partie.state.scores[0] ?? 0}–{partie.state.scores[1] ?? 0}{' '}
          {partie.noms[1]}
        </span>
        <Carnet
          poche
          actions={
            <button type="button" className="carnet-action" onClick={onQuitter}>
              Terminer la partie
            </button>
          }
        />
      </header>
      <main>
        <span className="pk-passage-volet" aria-hidden="true">
          Code de {nom}
        </span>
        <h1>Passez le téléphone à {nom}</h1>
        <p>
          {partie.state.leg === 1 && (essais === null ? `${nom} n’a pas trouvé. ` : `${nom} a trouvé en ${String(essais)} essai${essais > 1 ? 's' : ''}. `)}
          À {nom} de composer un code secret. {autre} regarde ailleurs.{plafond}
        </p>
      </main>
      <div className="pk-guichet">
        <button
          type="button"
          className="pk-composteur est-pret"
          disabled={!pret}
          onClick={() => {
            bruitages.clic();
            vibrer(12);
            onOuvrir();
          }}
        >
          C’est moi, {nom}
        </button>
      </div>
    </div>
  );
}

function Preparation({ onDepart }: { onDepart: (noms: [string, string], options: RoomOptions) => void }): JSX.Element {
  const retenus = useMemo(chargerReglages, []);
  const [noms, setNoms] = useState<[string, string]>(() => retenus?.noms ?? [loadName(), '']);
  const [options, setOptions] = useState<RoomOptions>(() => sanitizeOptions(retenus?.options));
  const pushNotice = useStore((state) => state.pushNotice);
  const second = useRef<HTMLInputElement>(null);

  const partir = () => {
    const choisis: [string, string] = [noms[0].trim() || 'Joueur 1', noms[1].trim() || 'Joueur 2'];
    if (choisis[0].toLowerCase() === choisis[1].toLowerCase()) {
      pushNotice('Il faut deux prénoms différents.');
      return;
    }
    bruitages.claque();
    vibrer([14, 40, 22]);
    sauverReglages({ noms: choisis, options });
    onDepart(choisis, options);
  };

  return (
    <div className="pk pk-salon">
      <header className="pk-barre">
        <button type="button" className="plaque" onClick={goHome}>
          Retour
        </button>
        <Carnet poche />
      </header>
      <main className="pk-tableau">
        <h1>
          <Enseigne texte="UN SEUL TÉLÉPHONE" max={30} pas={30} />
        </h1>
        <p className="pk-tableau-sous">
          Chacun compose son code à l’abri de l’autre. Ensuite, le téléphone reste entre vous.
        </p>
        <div className="pk-prenoms">
          {([0, 1] as const).map((seat) => (
            <label key={seat} className="pk-billet pk-billet--nom">
              <span>{seat === 0 ? 'Premier voyageur' : 'Second voyageur'}</span>
              <input
                ref={seat === 1 ? second : undefined}
                value={noms[seat]}
                onChange={(event) =>
                  setNoms((avant) => (seat === 0 ? [event.target.value, avant[1]] : [avant[0], event.target.value]))
                }
                onKeyDown={(event) => {
                  if (event.key !== 'Enter') return;
                  if (seat === 0) second.current?.focus();
                  else event.currentTarget.blur();
                }}
                maxLength={MAX_NAME_LENGTH}
                autoComplete="off"
                enterKeyHint={seat === 0 ? 'next' : 'done'}
                placeholder={seat === 0 ? 'Joueur 1' : 'Joueur 2'}
              />
            </label>
          ))}
        </div>
        <Reglages
          options={options}
          editable
          local
          onRegler={(patch) => {
            const suite = applyOption(options, patch);
            if (suite.correction !== null) pushNotice(suite.correction);
            setOptions(suite.options);
          }}
        />
      </main>
      <div className="pk-guichet">
        <button type="button" className="pk-composteur est-pret" onClick={partir}>
          Donner le départ
        </button>
      </div>
    </div>
  );
}
