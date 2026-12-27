/**
 * Le poste du pouce : le billet qu'on compose, la réserve, le composteur.
 *
 * Trois gestes, et chacun a son équivalent au toucher simple :
 *  - une fiche se **glisse** de la réserve vers une place, ou d'une place à
 *    une autre (toucher la place puis la couleur fait pareil) ;
 *  - une fiche tirée hors du billet s'en va (bouton « Retirer ») ;
 *  - le billet plein se **pousse vers le haut dans la fente** : il est composté
 *    et part au plateau (bouton « Composter »).
 *
 * Le doigt cache ce qu'il porte : la fiche en main flotte au-dessus de lui, et
 * c'est elle qui vise. Pendant un geste, la position s'écrit directement dans
 * le style ; React n'est prévenu que lorsque la place visée change.
 */

import { useEffect, useRef, useState, type CSSProperties, type JSX, type PointerEvent as Appui, type ReactNode } from 'react';

import { bruitages } from '@tombp/arcade';

import type { RoomOptions } from '@mastommind/engine';

import { colourLabel, colourOf } from '../anim/tokens.js';
import { colourFromKey, isSpent, toCode } from '../lib/duel.js';
import { vibrer } from '../lib/telephone.js';
import { Fiche } from '../train/Fiche.js';
import {
  brouillonVide,
  echanger,
  effacer,
  estPlein,
  placeVisee,
  poser,
  poserSur,
  remplir,
  retirer,
  toucher,
  type Brouillon,
} from './brouillon.js';

export interface DockProps {
  options: RoomOptions;
  /** Ce qui identifie la rangée : quand il change, le billet repart vierge. */
  rang: string;
  /** Faux : rien à composer en ce moment. */
  actif: boolean;
  /** L'écran rattrape le serveur : on compose, l'envoi attend. */
  disabled: boolean;
  /** Le code secret, et non une proposition. */
  secret?: boolean;
  /** Rend `false` si l'envoi a été refusé : le billet revient. */
  onSubmit: (code: number[]) => Promise<boolean>;
  /** Mes rangées déjà jouées, pour repartir de l'une d'elles. */
  precedents?: readonly (readonly number[])[];
  consigne: ReactNode;
  /** À qui le tour, quand rien ne presse : le billet entamé dit alors ce qu'il manque. */
  aQui?: string | undefined;
  /** Ce que propose le gros bouton quand il n'y a rien à composer. */
  action?: { libelle: string; surClic: () => void } | undefined;
  /** Le joueur touche au billet : l'écran revient sur son plateau. */
  onSaisie?: () => void;
  siege: number;
}

interface Vol {
  couleur: number;
  /** Place d'origine ; `null` : elle vient de la réserve. */
  de: number | null;
  cible: number | null;
}

/** La fiche en main flotte à cette distance au-dessus du doigt. */
const DEGAGEMENT = 40;
/** Course à partir de laquelle le billet est pris par le composteur. */
const COURSE = 44;
const SEUIL = 9;

export function Dock({
  options,
  rang,
  actif,
  disabled,
  secret = false,
  onSubmit,
  precedents = [],
  consigne,
  aQui,
  action,
  onSaisie,
  siege,
}: DockProps): JSX.Element {
  const [b, setB] = useState<Brouillon>(() => brouillonVide(options.colonnes));
  const [vol, setVol] = useState<Vol | null>(null);
  const [parti, setParti] = useState(false);
  const [arme, setArme] = useState(false);
  const [repris, setRepris] = useState(0);
  const courant = useRef(b);
  const billet = useRef<HTMLDivElement>(null);
  const main = useRef<HTMLDivElement>(null);
  const relacher = useRef<(() => void) | null>(null);
  const clicIgnore = useRef(false);

  const ecrire = (suivant: Brouillon) => {
    courant.current = suivant;
    setB(suivant);
  };

  useEffect(() => {
    relacher.current?.();
    ecrire(brouillonVide(options.colonnes));
    setParti(false);
    setArme(false);
    setRepris(0);
  }, [rang, options.colonnes]);

  useEffect(() => () => relacher.current?.(), []);

  const plein = estPlein(b);
  const vide = b.cases.every((c) => c === null);
  const vise = parti ? -1 : placeVisee(b);
  const libre = actif && !parti;

  const jouer = (suivant: Brouillon) => {
    if (suivant === courant.current) return;
    onSaisie?.();
    ecrire(suivant);
  };

  const prendre = (couleur: number) => {
    if (!libre) return;
    bruitages.clic();
    vibrer(8);
    jouer(poser(courant.current, couleur, options));
  };

  const surPlace = (place: number) => {
    if (!libre) return;
    vibrer(8);
    jouer(toucher(courant.current, place, options));
  };

  const envoyer = async (code: number[]) => {
    setParti(true);
    bruitages.claque();
    vibrer([14, 40, 22]);
    onSaisie?.();
    if (!(await onSubmit(code))) setParti(false);
  };

  const composter = () => {
    const code = toCode(courant.current.cases);
    if (code === null || !libre) return;
    if (disabled) {
      setArme(true);
      return;
    }
    void envoyer(code);
  };

  // L'adversaire vient de jouer : l'envoi demandé pendant sa mise en scène part
  // au premier instant possible.
  useEffect(() => {
    if (!arme || disabled) return;
    setArme(false);
    const code = toCode(courant.current.cases);
    if (code !== null && actif) void envoyer(code);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arme, disabled, actif]);

  /** Repart d'une rangée déjà jouée ; chaque appui remonte d'une rangée. */
  const reprendre = () => {
    if (!libre || precedents.length === 0) return;
    const rangs = precedents.length;
    const code = precedents[rangs - 1 - (repris % rangs)];
    if (code === undefined) return;
    bruitages.clic();
    vibrer(8);
    setRepris((n) => n + 1);
    jouer(remplir(code));
  };

  const auHasard = () => {
    let suivant = brouillonVide(options.colonnes);
    for (let place = 0; place < options.colonnes; place += 1) {
      const pot = Array.from({ length: options.couleurs }, (_, c) => c).filter((c) => !isSpent(suivant.cases, c, options));
      const tiree = pot[Math.floor(Math.random() * pot.length)];
      if (tiree !== undefined) suivant = poserSur(suivant, tiree, place, options);
    }
    bruitages.clic();
    jouer(suivant);
  };

  /* ---------------- Les gestes ---------------- */

  /** La place sous la fiche en main, ou `null`. */
  const placeSous = (x: number, y: number): number | null => {
    const cadre = billet.current?.getBoundingClientRect();
    if (cadre === undefined || y < cadre.top - 16 || y > cadre.bottom + 14) return null;
    let mieux: number | null = null;
    let ecart = 44;
    billet.current?.querySelectorAll('[data-place]').forEach((el, i) => {
      const r = el.getBoundingClientRect();
      const d = Math.abs(x - (r.left + r.width / 2));
      if (d < ecart) {
        ecart = d;
        mieux = i;
      }
    });
    return mieux;
  };

  const surAppui = (event: Appui<HTMLDivElement>) => {
    clicIgnore.current = false;
    if (!libre || relacher.current !== null || !event.isPrimary || event.button !== 0) return;
    const source = event.target as HTMLElement;
    const place = source.closest<HTMLElement>('[data-place]')?.dataset.place;
    const teinte = source.closest<HTMLElement>('[data-couleur]:not(:disabled)')?.dataset.couleur;
    const surBillet = source.closest('[data-billet]') !== null;
    if (teinte === undefined && !surBillet) return;

    const { pointerId, clientX: x0, clientY: y0 } = event;
    const de = place === undefined ? null : Number(place);
    const couleur = teinte !== undefined ? Number(teinte) : de === null ? null : (courant.current.cases[de] ?? null);
    const pret = estPlein(courant.current);
    let mode: 'fiche' | 'billet' | null = null;
    let cible: number | null = null;
    let engage = false;
    let dernier = { y: y0, t: event.timeStamp, v: 0 };

    const suivreFiche = (x: number, y: number) => {
      if (main.current) main.current.style.transform = `translate(${String(x)}px, ${String(y - DEGAGEMENT)}px)`;
      const sous = placeSous(x, y - DEGAGEMENT);
      if (sous !== cible) {
        cible = sous;
        if (sous !== null) vibrer(6);
        setVol({ couleur: couleur as number, de, cible: sous });
      }
    };

    const bouger = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return;
      const dx = e.clientX - x0;
      const dy = e.clientY - y0;
      if (mode === null) {
        if (Math.hypot(dx, dy) < SEUIL) return;
        clicIgnore.current = true;
        // Sur le billet, la verticale pousse le billet et l'horizontale prend
        // une fiche ; depuis la réserve, tout geste prend une fiche.
        if (teinte !== undefined) mode = 'fiche';
        else if (-dy > Math.abs(dx)) mode = 'billet';
        else if (couleur !== null) mode = 'fiche';
        else return;
        if (mode === 'fiche') setVol({ couleur: couleur as number, de, cible: null });
      }
      if (mode === 'fiche') {
        suivreFiche(e.clientX, e.clientY);
        return;
      }
      const dt = e.timeStamp - dernier.t;
      if (dt > 0) dernier = { y: e.clientY, t: e.timeStamp, v: (e.clientY - dernier.y) / dt };
      // Un billet incomplet résiste : la fente ne le prend pas.
      const course = Math.min(0, pret ? dy : dy / 5);
      if (billet.current) {
        billet.current.style.transition = 'none';
        billet.current.style.transform = `translateY(${String(Math.max(course, -64))}px)`;
      }
      if (pret && dy < -COURSE !== engage) {
        engage = !engage;
        vibrer(engage ? 16 : 6);
        billet.current?.classList.toggle('est-engage', engage);
      }
    };

    const nettoyer = () => {
      window.removeEventListener('pointermove', bouger);
      window.removeEventListener('pointerup', lacher);
      window.removeEventListener('pointercancel', annuler);
      relacher.current = null;
      setVol(null);
      if (billet.current) {
        billet.current.style.transition = '';
        billet.current.style.transform = '';
        billet.current.classList.remove('est-engage');
      }
    };
    const annuler = (e: PointerEvent) => {
      if (e.pointerId === pointerId) nettoyer();
    };
    const lacher = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return;
      const dy = e.clientY - y0;
      const lance = dy < -22 && dernier.v < -0.45 && e.timeStamp - dernier.t < 80;
      nettoyer();
      if (mode === 'billet') {
        if (pret && (dy < -COURSE || lance)) composter();
        return;
      }
      if (mode !== 'fiche' || couleur === null) return;
      if (cible !== null) {
        bruitages.clic();
        vibrer(10);
        jouer(de === null ? poserSur(courant.current, couleur, cible, options) : echanger(courant.current, de, cible));
      } else if (de !== null && Math.abs(dy) > 60) {
        vibrer(10);
        jouer(retirer(courant.current, de));
      }
    };

    window.addEventListener('pointermove', bouger);
    window.addEventListener('pointerup', lacher);
    window.addEventListener('pointercancel', annuler);
    relacher.current = nettoyer;
  };

  /* ---------------- Le clavier, pour qui en branche un ---------------- */

  useEffect(() => {
    if (!libre) return;
    const surTouche = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const cible = event.target as HTMLElement | null;
      if (cible?.closest?.('input, [role="dialog"]')) return;
      if (event.key === 'Enter') {
        // Entrée sur un bouton doit activer ce bouton-là, pas envoyer.
        if (cible?.closest?.('button')) return;
        event.preventDefault();
        composter();
      } else if (event.key === 'Backspace') {
        event.preventDefault();
        jouer(effacer(courant.current));
      } else {
        const couleur = colourFromKey(event.key, options.couleurs);
        if (couleur !== null) prendre(couleur);
      }
    };
    window.addEventListener('keydown', surTouche);
    return () => window.removeEventListener('keydown', surTouche);
  });

  const verbe = secret ? 'Sceller' : 'Composter';
  const manque = b.cases.filter((c) => c === null).length;
  const encore = `encore ${String(manque)} fiche${manque > 1 ? 's' : ''}`;
  const dit =
    b.prise !== null ? (
      <>Touchez la place où poser le {colourOf(b.prise).name.toLowerCase()}</>
    ) : libre && plein && !arme ? (
      <>
        Billet prêt : poussez-le dans la fente <span aria-hidden="true">▲</span>
      </>
    ) : libre && !vide && aQui !== undefined ? (
      <>
        {aQui} : {encore}
      </>
    ) : (
      consigne
    );

  return (
    <div className="pk-dock" data-siege={siege}>
      <div className={`pk-fente${libre && plein ? ' est-prete' : ''}`}>
        <p role="status" aria-live="polite">
          {dit}
        </p>
      </div>

      <div
        className="pk-mains"
        onPointerDown={surAppui}
        onClickCapture={(event) => {
          if (!clicIgnore.current) return;
          clicIgnore.current = false;
          event.stopPropagation();
          event.preventDefault();
        }}
      >
        <div className="pk-glissiere">
          <div
            ref={billet}
            data-billet=""
            className={`pk-billet${parti ? ' est-parti' : ''}${actif ? '' : ' est-inactif'}${secret ? ' pk-billet--secret' : ''}`}
            style={{ '--cols': options.colonnes } as CSSProperties}
            role="group"
            aria-label={secret ? 'Votre code secret' : 'Votre proposition'}
          >
            {b.cases.map((couleur, place) => (
              <button
                key={place}
                type="button"
                data-place={place}
                className={`pk-place${libre && vise === place ? ' est-visee' : ''}${vol?.cible === place ? ' est-cible' : ''}${
                  vol?.de === place ? ' est-en-vol' : ''
                }`}
                disabled={!libre}
                onClick={() => surPlace(place)}
                aria-label={`Place ${String(place + 1)}, ${colourLabel(couleur)}${vise === place ? ', choisie' : ''}`}
              >
                {couleur !== null && <Fiche key={couleur} colour={couleur} label="" className="fiche--posee" />}
              </button>
            ))}
          </div>
        </div>

        <div className="pk-reserve" role="group" aria-label="Les fiches de couleur" data-n={options.couleurs}>
          {Array.from({ length: options.couleurs }, (_, c) => {
            const posee = isSpent(b.cases, c, options);
            return (
              <button
                key={c}
                type="button"
                data-couleur={c}
                className={`pk-choix${b.prise === c ? ' est-prise' : ''}${posee ? ' est-posee' : ''}`}
                disabled={!libre}
                onClick={() => prendre(c)}
                aria-label={`${colourLabel(c)}${posee ? ', déjà posée' : ''}`}
              >
                <Fiche colour={c} label="" />
                <span aria-hidden="true">{colourOf(c).name}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="pk-actions">
        <button
          type="button"
          className="pk-outil"
          onClick={() => {
            vibrer(8);
            jouer(effacer(courant.current));
          }}
          disabled={!libre || vide}
        >
          Retirer
        </button>
        {secret ? (
          <button type="button" className="pk-outil" onClick={auHasard} disabled={!libre}>
            Au hasard
          </button>
        ) : (
          <button type="button" className="pk-outil" onClick={reprendre} disabled={!libre || precedents.length === 0}>
            Reprendre
          </button>
        )}
        {action !== undefined ? (
          <button type="button" className="pk-composteur est-pret" onClick={action.surClic}>
            {action.libelle}
          </button>
        ) : (
          <button
            type="button"
            className={`pk-composteur${plein && libre ? ' est-pret' : ''}`}
            onClick={composter}
            disabled={!libre || !plein}
            aria-label={libre && !plein ? `${verbe}, ${encore}` : undefined}
          >
            {arme || parti ? 'Envoi…' : libre && !plein ? encore : verbe}
          </button>
        )}
      </div>

      {vol !== null && (
        <div ref={main} className="pk-en-main" aria-hidden="true">
          <Fiche colour={vol.couleur} label="" />
        </div>
      )}
    </div>
  );
}
