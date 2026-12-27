/**
 * Le hall au téléphone : tout le départ dans un écran, au pouce.
 *
 * Le tableau dit où l'on va, le billet dit qui part, et partir reste ce que
 * c'est ailleurs dans le Train : composter. On pousse le billet dans la fente,
 * ou l'on appuie sur le gros bouton. La règle et les réglages de rendu sont
 * derrière leurs plaques.
 */

import { bruitages, LienArcade } from '@tombp/arcade';
import { useEffect, useRef, useState, type JSX } from 'react';

import { DEFAULT_OPTIONS } from '@mastommind/engine';

import { addBot, createTable, joinTable } from '../lib/actions.js';
import { loadName, MAX_NAME_LENGTH, saveName } from '../lib/identity.js';
import { useQualite } from '../lib/qualite/index.js';
import { CODE_LENGTH, goToLocal } from '../lib/router.js';
import { vibrer } from '../lib/telephone.js';
import { Carnet } from '../train/Carnet.js';
import { Fiche, Marques } from '../train/Fiche.js';
import { Palettes } from '../train/Palettes.js';
import { texturesHall } from '../train/textures.js';
import { Enseigne } from './Enseigne.js';
import { Feuille } from './Feuille.js';
import { usePoussee } from './usePoussee.js';

type Ligne = 'ouvrir' | 'rejoindre' | 'robot' | 'local';

const LIGNES: readonly { id: Ligne; destination: string; detail: string; bouton: string }[] = [
  { id: 'ouvrir', destination: 'OUVRIR UNE TABLE', detail: 'Chacun le sien : vous invitez, il rejoint', bouton: 'Ouvrir une table' },
  { id: 'rejoindre', destination: 'REJOINDRE', detail: 'Avec le code reçu', bouton: 'Rejoindre la table' },
  { id: 'robot', destination: 'CONTRE LE ROBOT', detail: 'Trois niveaux, sans attendre personne', bouton: 'Jouer contre le robot' },
  { id: 'local', destination: 'UN SEUL TÉLÉPHONE', detail: 'À deux, on se le passe. Même sans réseau', bouton: 'Jouer à deux ici' },
];

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function HallPoche({ initialCode }: { initialCode: string }): JSX.Element {
  const [nom, setNom] = useState(loadName);
  const [code, setCode] = useState(initialCode.toUpperCase().slice(0, CODE_LENGTH));
  const [choisie, setChoisie] = useState<Ligne>(initialCode === '' ? 'ouvrir' : 'rejoindre');
  const [parti, setParti] = useState(false);
  const [rappel, setRappel] = useState('');
  const [regle, setRegle] = useState(false);
  const { mouvement } = useQualite();
  const champNom = useRef<HTMLInputElement>(null);
  const champCode = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const id = requestAnimationFrame(() => setTimeout(texturesHall, 0));
    return () => cancelAnimationFrame(id);
  }, []);

  const ligne = LIGNES.find((l) => l.id === choisie) ?? LIGNES[0];

  const partir = async () => {
    if (parti) return;
    if (choisie !== 'local' && nom.trim() === '') {
      setRappel('Écrivez votre nom sur le billet.');
      champNom.current?.focus();
      return;
    }
    if (choisie === 'rejoindre' && code.length < CODE_LENGTH) {
      setRappel('Il manque le code de la table.');
      champCode.current?.focus();
      return;
    }
    setRappel('');
    setParti(true);
    bruitages.claque();
    vibrer([14, 40, 22]);
    await pause(mouvement === 'reduit' ? 0 : 320);
    if (choisie === 'local') {
      if (nom.trim() !== '') saveName(nom.trim());
      goToLocal();
      return;
    }
    let ok: string | undefined;
    if (choisie === 'rejoindre') ok = await joinTable(code, nom.trim());
    else {
      ok = await createTable(nom.trim(), DEFAULT_OPTIONS);
      if (ok !== undefined && choisie === 'robot') await addBot(1);
    }
    if (ok === undefined) setParti(false);
  };

  const poussee = usePoussee<HTMLDivElement>(!parti, () => void partir());

  return (
    <div className="pk pk-hall">
      <header className="pk-barre">
        <LienArcade id="TBP-004" className="plaque plaque--arcade" />
        <button type="button" className="plaque" onClick={() => setRegle(true)}>
          Règle
        </button>
        <Carnet poche />
      </header>

      <form
        className="pk-tableau"
        aria-label="Tableau des départs"
        onSubmit={(event) => {
          event.preventDefault();
          void partir();
        }}
      >
        <h1>
          <Enseigne texte="MASTOMMIND" max={52} delai={150} pas={60} label="MastomMind" />
        </h1>
        <p className="pk-tableau-sous">Cassez son code avant qu’il casse le vôtre</p>
        <div className="pk-lignes" role="radiogroup" aria-label="Départs">
          {LIGNES.map((l, i) => (
            <div key={l.id} className={`pk-ligne${choisie === l.id ? ' est-choisie' : ''}`}>
              <button
                type="button"
                role="radio"
                aria-checked={choisie === l.id}
                aria-label={`${l.bouton}. ${l.detail}`}
                onClick={() => {
                  vibrer(8);
                  setChoisie(l.id);
                  setRappel('');
                  if (l.id === 'rejoindre' && code.length < CODE_LENGTH) champCode.current?.focus();
                }}
              >
                <span className="pk-ligne-lampe" aria-hidden="true" />
                <span className="pk-ligne-texte" aria-hidden="true">
                  <Palettes texte={l.destination} className="pk-destination" delai={500 + i * 80} pas={22} />
                  <small>{l.detail}</small>
                </span>
              </button>
              {l.id === 'rejoindre' && (
                <input
                  ref={champCode}
                  className="pk-code"
                  value={code}
                  onChange={(event) => {
                    const lu = event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LENGTH);
                    setCode(lu);
                    setChoisie('rejoindre');
                    // Le code est complet : le clavier se range, le composteur revient.
                    if (lu.length === CODE_LENGTH) event.target.blur();
                  }}
                  onFocus={() => setChoisie('rejoindre')}
                  maxLength={CODE_LENGTH}
                  autoComplete="off"
                  autoCapitalize="characters"
                  autoCorrect="off"
                  spellCheck={false}
                  enterKeyHint="go"
                  aria-label="Code de la table"
                  placeholder="CODE"
                />
              )}
            </div>
          ))}
        </div>
      </form>

      <div className="pk-guichet">
        <div className="pk-fente est-prete">
          <p role="status">{rappel === '' ? <>Poussez le billet dans la fente <span aria-hidden="true">▲</span></> : rappel}</p>
        </div>
        <div className="pk-glissiere">
          <div
            ref={poussee.ref}
            onPointerDown={poussee.onPointerDown}
            className={`pk-billet pk-billet--nom${parti ? ' est-parti' : ''}`}
          >
            <label>
              <span>Voyageur</span>
              <input
                ref={champNom}
                value={nom}
                onChange={(event) => {
                  setNom(event.target.value);
                  setRappel('');
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') event.currentTarget.blur();
                }}
                maxLength={MAX_NAME_LENGTH}
                autoComplete="nickname"
                enterKeyHint="done"
                placeholder="votre nom"
                aria-label="Votre pseudo"
              />
            </label>
            <span className="pk-billet-trajet" aria-hidden="true">
              Aller simple
              <br />
              <b>0,00 F</b>
            </span>
          </div>
        </div>
        <button type="button" className="pk-composteur est-pret" onClick={() => void partir()} disabled={parti}>
          {ligne?.bouton}
        </button>
      </div>

      {regle && (
        <Feuille titre="Avis aux voyageurs" onFermer={() => setRegle(false)}>
          <div className="pk-regle">
            <p>Chacun cache un code de couleurs, chacun cherche celui de l’autre.</p>
            <div className="pk-regle-exemple">
              <span>
                {[0, 2, 4, 1].map((c, i) => (
                  <Fiche key={i} colour={c} />
                ))}
              </span>
              <Marques mark={{ exact: 2, colour: 1 }} colonnes={4} />
            </div>
            <p>
              <b>Pion noir :</b> bonne couleur, bonne place. <b>Pion blanc :</b> bonne couleur, mauvaise place. Ici, deux
              bien placées et une mal placée.
            </p>
            <p>
              Le verdict dit <strong>combien</strong>, jamais <strong>où</strong> : à vous de déduire. Le premier qui
              casse le code gagne la manche.
            </p>
          </div>
        </Feuille>
      )}
    </div>
  );
}
