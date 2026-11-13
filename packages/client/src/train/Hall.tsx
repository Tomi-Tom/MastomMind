/**
 * L'accueil : le hall de la gare de l'Est, 20 h 04.
 *
 * Le grand tableau des départs à palettes : le titre tombe palette par
 * palette, chaque choix est un train au départ, et le code d'une table se tape
 * directement dans les palettes de la ligne « Rejoindre ». Dessous, le billet
 * en carton (le pseudo s'écrit dessus), le composteur orange et l'horloge du
 * quai. L'affiche « Avis aux voyageurs » apprend la seule règle qui compte :
 * le verdict dit combien, jamais où.
 *
 * Partir, c'est composter : le billet se poinçonne, file dans le composteur,
 * et l'on monte dans le wagon-restaurant — le salon.
 *
 * Deux dispositions, le même meuble : la scène 16:9 mise à l'échelle, et une
 * colonne au téléphone (`compact`).
 */

import { LienArcade } from '@tombp/arcade';
import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type JSX, type KeyboardEvent } from 'react';

import { DEFAULT_OPTIONS } from '@mastommind/engine';

import { addBot, createTable, joinTable } from '../lib/actions.js';
import { loadName, MAX_NAME_LENGTH } from '../lib/identity.js';
import { useQualite } from '../lib/qualite/index.js';
import { CODE_LENGTH } from '../lib/router.js';
import { Carnet } from './Carnet.js';
import { Fiche, Marques } from './Fiche.js';
import { Palettes } from './Palettes.js';
import { texturesHall } from './textures.js';
import { Scene } from './Wagon.js';

type Ligne = 'ouvrir' | 'rejoindre' | 'robot';

const LIGNES: readonly { id: Ligne; heure: string; voie: string; obs: string; detail: string }[] = [
  { id: 'ouvrir', heure: '20:05', voie: 'A', obs: 'À l’heure', detail: 'vous réglez la partie' },
  { id: 'rejoindre', heure: '20:12', voie: 'B', obs: 'Tapez le code', detail: 'quatre lettres, puis Entrée' },
  { id: 'robot', heure: '20:20', voie: 'C', obs: 'Sans arrêt', detail: 'un robot vous attend au salon' },
];

/** Le code montré sur l'affiche : quatre fiches, quatre formes. */
const EXEMPLE = [0, 2, 4, 1];

export function Hall({ initialCode, compact }: { initialCode: string; compact: boolean }): JSX.Element {
  const [name, setName] = useState(loadName);
  const [code, setCode] = useState(initialCode.toUpperCase().slice(0, CODE_LENGTH));
  const [choisie, setChoisie] = useState<Ligne>(initialCode ? 'rejoindre' : 'ouvrir');
  const [etape, setEtape] = useState<'attente' | 'composte' | 'parti'>('attente');
  const [rappel, setRappel] = useState(false);
  const { mouvement } = useQualite();
  const champNom = useRef<HTMLInputElement>(null);
  const champCode = useRef<HTMLInputElement>(null);
  const lignes = useRef<(HTMLButtonElement | null)[]>([]);

  // Les matières du hall se peignent juste après la première image : le
  // tableau s'affiche d'abord, la verrière et le carton suivent.
  useEffect(() => {
    const id = requestAnimationFrame(() => setTimeout(texturesHall, 0));
    return () => cancelAnimationFrame(id);
  }, []);

  const reduit = mouvement === 'reduit';
  const nom = name.trim();

  const partir = async (ligne: Ligne) => {
    setChoisie(ligne);
    if (etape !== 'attente') return;
    if (nom === '') {
      setRappel(true);
      champNom.current?.focus();
      return;
    }
    if (ligne === 'rejoindre' && code.length < CODE_LENGTH) {
      champCode.current?.focus();
      return;
    }
    setRappel(false);
    // Le billet se composte, file dans le composteur, puis le train part.
    setEtape('composte');
    await attendre(reduit ? 0 : 260);
    setEtape('parti');
    await attendre(reduit ? 120 : 640);
    let ok: string | undefined;
    if (ligne === 'rejoindre') ok = await joinTable(code, nom);
    else {
      ok = await createTable(nom, DEFAULT_OPTIONS);
      if (ok !== undefined && ligne === 'robot') await addBot(1);
    }
    if (ok === undefined) setEtape('attente');
  };

  const surTouche = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const n = LIGNES.length;
      const cible = (index + (event.key === 'ArrowDown' ? 1 : n - 1)) % n;
      lignes.current[cible]?.focus();
    }
  };

  const surCode = (valeur: string) => {
    setCode(valeur.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LENGTH));
    setChoisie('rejoindre');
  };

  const surSoumettre = (event: FormEvent) => {
    event.preventDefault();
    void partir(choisie);
  };

  const codeAffiche = `REJOINDRE ${code.padEnd(CODE_LENGTH, '·')}`;

  const contenu = (
    <div className={`hall${compact ? ' hall--compact' : ''}`} data-etape={etape}>
      {!compact && (
        <>
          <div className="hall-verriere" aria-hidden="true" />
          <div className="hall-mur" aria-hidden="true" />
          <div className="hall-sol" aria-hidden="true" />
          <div className="hall-rayons" aria-hidden="true" />
          <Poussiere />
        </>
      )}

      <div className="hall-coin hall-coin--g">
        <LienArcade id="TBP-004" className="plaque plaque--arcade" />
      </div>
      <Carnet className="hall-coin hall-coin--d" />

      <form className="tableau" onSubmit={surSoumettre} aria-label="Tableau des départs">
        <div className="tableau-tete" aria-hidden="true">
          <span>Départ</span>
          <span>Destination</span>
          <span>Voie</span>
          <span>Observations</span>
        </div>
        <h1 className="tableau-titre">
          <Palettes texte="MASTOMMIND" className="vl-titre" delai={200} pas={70} label="MastomMind" />
        </h1>
        <p className="tableau-sous">
          <Palettes
            texte={compact ? 'LE MASTERMIND À DEUX' : 'LE MASTERMIND À DEUX, EN MÊME TEMPS'}
            className="vl-sous"
            delai={700}
            pas={22}
            label="Le Mastermind à deux, en même temps"
          />
        </p>

        {LIGNES.map((ligne, index) => {
          const destination =
            ligne.id === 'ouvrir' ? 'OUVRIR UNE TABLE' : ligne.id === 'robot' ? 'CONTRE LE ROBOT' : codeAffiche;
          const libelle =
            ligne.id === 'rejoindre'
              ? `Rejoindre une table${code.length === CODE_LENGTH ? ` : ${code}` : ''}, départ ${ligne.heure.replace(':', ' h ')}`
              : `${ligne.id === 'ouvrir' ? 'Ouvrir une table' : 'Jouer contre le robot'}, départ ${ligne.heure.replace(':', ' h ')}`;
          return (
            <div key={ligne.id} className={`ligne${choisie === ligne.id ? ' ligne--choisie' : ''}`}>
              <button
                ref={(el) => {
                  lignes.current[index] = el;
                }}
                type="button"
                className="ligne-bouton"
                aria-label={libelle}
                onClick={() => void partir(ligne.id)}
                onKeyDown={(event) => surTouche(event, index)}
              />
              <span className="ligne-lampe" aria-hidden="true" />
              <Palettes texte={ligne.heure} className="vl-ligne" delai={900 + index * 60} pas={30} label={ligne.heure} />
              <Palettes
                texte={destination}
                className="vl-ligne ligne-dest"
                delai={960 + index * 60}
                pas={30}
                largeur={16}
                label={destination}
                curseur={ligne.id === 'rejoindre' ? 10 + Math.min(code.length, CODE_LENGTH - 1) : null}
              />
              <Palettes texte={ligne.voie} className="vl-ligne ligne-voie" delai={1100 + index * 60} pas={30} />
              <span className="ligne-obs">
                {ligne.obs}
                <small>{ligne.detail}</small>
              </span>
              {ligne.id === 'rejoindre' && (
                <input
                  ref={champCode}
                  className="ligne-code"
                  value={code}
                  onChange={(event) => surCode(event.target.value)}
                  onFocus={() => setChoisie('rejoindre')}
                  maxLength={CODE_LENGTH}
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  aria-label="Code de la table"
                  placeholder="ABCD"
                />
              )}
            </div>
          );
        })}

        <div className="tableau-info" aria-label="Information voyageurs">
          <span>
            Information voyageurs : chacun cache un code, chacun cherche celui de l’autre, en même temps.{' '}
            <b>Le verdict dit combien, jamais où.</b> Un pion noir : bonne couleur, bonne place. Un blanc :
            bonne couleur, mauvaise place. Le premier qui casse le code gagne la manche.
          </span>
        </div>
        <button type="submit" className="sr-only">
          Partir
        </button>
      </form>

      <div className={`billet${rappel ? ' billet--rappel' : ''}`}>
        <div className="billet-cie">CHEMINS DE FER DU DUEL</div>
        <div className="billet-trajet">MASTOMMIND, ALLER SIMPLE</div>
        <label className="billet-ln">
          <span>Voyageur</span>
          <input
            ref={champNom}
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              if (event.target.value.trim() !== '') setRappel(false);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                void partir(choisie);
              }
            }}
            maxLength={MAX_NAME_LENGTH}
            autoComplete="nickname"
            placeholder="votre nom"
            aria-label="Votre pseudo"
          />
        </label>
        <div className="billet-ln billet-classe">
          2<sup>e</sup> cl. — valable pour un duel, 10 essais
        </div>
        {rappel && (
          <p className="billet-rappel" role="status">
            Écrivez votre nom sur le billet.
          </p>
        )}
        <div className="billet-prix">0,00 F</div>
        <div className="billet-num">N° 004 1312</div>
        <div className="billet-trous" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
      </div>

      <button type="button" className="composteur" onClick={() => void partir(choisie)}>
        <span className="composteur-pied" aria-hidden="true" />
        <span className="composteur-corps">
          <span className="composteur-txt">
            Compostez
            <br />
            votre billet
          </span>
          <span className="composteur-fente" aria-hidden="true" />
          <svg className="composteur-fleche" viewBox="0 0 40 40" aria-hidden="true">
            <path d="M20 34 6 18h9V6h10v12h9z" />
          </svg>
          <span className="composteur-choix">
            {choisie === 'ouvrir' ? 'Voie A : ouvrir' : choisie === 'robot' ? 'Voie C : robot' : 'Voie B : rejoindre'}
          </span>
        </span>
      </button>

      <Horloge />

      <aside className="avis" aria-label="Avis aux voyageurs">
        <b className="avis-titre">Avis aux voyageurs</b>
        <span className="avis-code">
          {EXEMPLE.map((c, i) => (
            <Fiche key={i} colour={c} />
          ))}
        </span>
        <span className="avis-verdict">
          <Marques mark={{ exact: 2, colour: 1 }} colonnes={4} />
        </span>
        <p>
          Deux bien placées, une de la bonne couleur mais mal placée. Le verdict dit <strong>combien</strong>,
          jamais <strong>où</strong> : à vous de déduire.
        </p>
      </aside>

      {!compact && <p className="hall-pied">Choisissez un départ : clic, ou flèches et Entrée.</p>}
    </div>
  );

  if (compact) return <div className="hall-defile">{contenu}</div>;
  return (
    <Scene className="scene-hall" label="Le hall de la gare">
      {contenu}
    </Scene>
  );
}

function attendre(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** L'horloge du quai, à l'heure vraie ; la trotteuse ne tourne qu'en Splendide. */
function Horloge(): JSX.Element {
  const [maintenant, setMaintenant] = useState(() => new Date());
  const { palier, mouvement } = useQualite();
  useEffect(() => {
    const id = setInterval(() => setMaintenant(new Date()), 15_000);
    return () => clearInterval(id);
  }, []);
  const h = maintenant.getHours();
  const m = maintenant.getMinutes();
  const s = maintenant.getSeconds();
  const angleH = ((h % 12) + m / 60) * 30;
  const angleM = m * 6;
  const trotte = palier === 'haut' && mouvement === 'plein';
  const traits = Array.from({ length: 60 }, (_, i) => {
    const a = (i * 6 * Math.PI) / 180;
    const r1 = i % 5 ? 108 : 98;
    return (
      <line
        key={i}
        x1={125 + r1 * Math.sin(a)}
        y1={125 - r1 * Math.cos(a)}
        x2={125 + 114 * Math.sin(a)}
        y2={125 - 114 * Math.cos(a)}
        stroke="#1d1a16"
        strokeWidth={i % 5 ? 2 : 6}
      />
    );
  });
  return (
    <div className="horloge" role="img" aria-label={`Horloge du quai : ${String(h)} h ${String(m).padStart(2, '0')}`}>
      <svg viewBox="0 0 250 250" aria-hidden="true">
        {traits}
        <text x="125" y="170" textAnchor="middle" className="horloge-gare">
          gare de l’Est
        </text>
        <line
          x1="125"
          y1="125"
          x2={125 + 62 * Math.sin((angleH * Math.PI) / 180)}
          y2={125 - 62 * Math.cos((angleH * Math.PI) / 180)}
          stroke="#1d1a16"
          strokeWidth="9"
          strokeLinecap="round"
        />
        <line
          x1="125"
          y1="125"
          x2={125 + 92 * Math.sin((angleM * Math.PI) / 180)}
          y2={125 - 92 * Math.cos((angleM * Math.PI) / 180)}
          stroke="#1d1a16"
          strokeWidth="6"
          strokeLinecap="round"
        />
      </svg>
      <svg
        viewBox="0 0 250 250"
        className={`horloge-trotteuse${trotte ? ' horloge-trotteuse--tourne' : ''}`}
        style={{ '--depart': `${String(-s)}s`, '--s': s } as CSSProperties}
        aria-hidden="true"
      >
        <line x1="125" y1="150" x2="125" y2="22" stroke="#b5302a" strokeWidth="2.5" />
        <circle cx="125" cy="40" r="7" fill="#b5302a" />
        <circle cx="125" cy="125" r="6" fill="#1d1a16" />
      </svg>
    </div>
  );
}

/** La poussière dans les rayons du hall : Splendide seulement, en CSS pur. */
function Poussiere(): JSX.Element | null {
  const { palier, mouvement } = useQualite();
  if (palier !== 'haut' || mouvement !== 'plein') return null;
  return (
    <div className="hall-poussiere" aria-hidden="true">
      {Array.from({ length: 28 }, (_, i) => (
        <i
          key={i}
          style={
            {
              left: `${String((i * 47) % 1300)}px`,
              top: `${String((i * 131) % 1000)}px`,
              '--d': `${String(9 + (i % 7) * 2)}s`,
              '--r': `${String(-((i * 3.7) % 12))}s`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}
