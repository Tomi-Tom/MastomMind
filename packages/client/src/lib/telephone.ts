/**
 * Le téléphone : le reconnaître, et se servir de ce qu'il sait faire.
 *
 * « Téléphone » veut dire un doigt **et** un petit écran. Une tablette debout ou
 * une petite fenêtre d'ordinateur ont la même table, en plus grand : tout ce que
 * la scène du Train ne peut pas porter passe par `poche/`.
 */

import { useEffect, useRef, useState } from 'react';

const TELEPHONE = '(pointer: coarse) and (max-width: 760px), (pointer: coarse) and (max-height: 500px)';

/** Assez large pour deux plateaux côte à côte ; le même seuil que `poche.css`. */
const GRAND = '(min-width: 700px) and (min-height: 501px)';
const DOIGT = '(pointer: coarse)';

function lire(requete: string): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia(requete).matches;
}

function useMedia(requete: string): boolean {
  const [oui, setOui] = useState(() => lire(requete));
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia(requete);
    const suivre = () => setOui(media.matches);
    media.addEventListener('change', suivre);
    suivre();
    return () => media.removeEventListener('change', suivre);
  }, [requete]);
  return oui;
}

export function useTelephone(): boolean {
  return useMedia(TELEPHONE);
}

export function useGrandEcran(): boolean {
  return useMedia(GRAND);
}

/** On joue au doigt : les gestes s'expliquent, pas les touches. */
export function useDoigt(): boolean {
  return useMedia(DOIGT);
}

/** Une vibration brève. L'iPhone l'ignore : elle double toujours un son et un mouvement. */
export function vibrer(motif: number | number[] = 12): void {
  try {
    navigator.vibrate?.(motif);
  } catch {
    // Refusée par le navigateur : rien à dire au joueur.
  }
}

let numero = 0;

/**
 * Le bouton « retour » du téléphone ferme ce qui est ouvert.
 *
 * On pose une étape dans l'historique à l'ouverture. Si le panneau se ferme
 * autrement, on la retire — sauf si la page a déjà changé d'adresse entre
 * temps (quitter la table), auquel cas reculer ramènerait à la table quittée.
 * Le retrait est différé d'un tour : en développement, React monte deux fois.
 */
export function useRetour(ouvert: boolean, fermer: () => void): void {
  const action = useRef(fermer);
  action.current = fermer;
  const attente = useRef<{ id: number; minuterie: ReturnType<typeof setTimeout> } | null>(null);

  useEffect(() => {
    if (!ouvert) return;
    let id: number;
    if (attente.current !== null) {
      clearTimeout(attente.current.minuterie);
      id = attente.current.id;
      attente.current = null;
    } else {
      numero += 1;
      id = numero;
      history.pushState({ panneau: id }, '');
    }
    const surRetour = () => action.current();
    window.addEventListener('popstate', surRetour);
    return () => {
      window.removeEventListener('popstate', surRetour);
      attente.current = {
        id,
        minuterie: setTimeout(() => {
          attente.current = null;
          const etat: unknown = history.state;
          if (typeof etat === 'object' && etat !== null && 'panneau' in etat && etat.panneau === id) history.back();
        }, 0),
      };
    };
  }, [ouvert]);
}

/** Garde l'écran allumé tant que `actif`. Un refus reste silencieux. */
export function useEcranAllume(actif: boolean): void {
  useEffect(() => {
    if (!actif || typeof navigator === 'undefined' || !('wakeLock' in navigator)) return;
    let verrou: WakeLockSentinel | null = null;
    let fini = false;
    const demander = () => {
      if (document.visibilityState !== 'visible') return;
      navigator.wakeLock.request('screen').then(
        (obtenu) => {
          if (fini) void obtenu.release().catch(() => undefined);
          else verrou = obtenu;
        },
        () => undefined,
      );
    };
    demander();
    // Le navigateur rend le verrou quand la page passe à l'arrière-plan.
    document.addEventListener('visibilitychange', demander);
    return () => {
      fini = true;
      document.removeEventListener('visibilitychange', demander);
      void verrou?.release().catch(() => undefined);
    };
  }, [actif]);
}
