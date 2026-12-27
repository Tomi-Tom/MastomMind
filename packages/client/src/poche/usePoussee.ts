/**
 * Pousser un billet vers le haut, dans la fente du composteur.
 *
 * Le même geste au hall et au salon qu'à la table : au-delà d'un pouce de
 * course, ou d'un coup sec, le billet part. En deçà, il revient. Un billet qui
 * n'est pas prêt résiste sous le doigt.
 */

import { useEffect, useRef, type PointerEvent as Appui, type RefObject } from 'react';

import { vibrer } from '../lib/telephone.js';

const COURSE = 44;

export function usePoussee<T extends HTMLElement>(
  pret: boolean,
  surComposte: () => void,
): { ref: RefObject<T | null>; onPointerDown: (event: Appui) => void } {
  const ref = useRef<T>(null);
  const action = useRef(surComposte);
  action.current = surComposte;
  const fin = useRef<(() => void) | null>(null);
  useEffect(() => () => fin.current?.(), []);

  const onPointerDown = (event: Appui) => {
    if (fin.current !== null || !event.isPrimary || event.button !== 0) return;
    const { pointerId, clientX: x0, clientY: y0, timeStamp: t0 } = event;
    let pris = false;
    let engage = false;
    const bouger = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return;
      const dy = e.clientY - y0;
      if (!pris) {
        if (Math.abs(dy) < 9 || Math.abs(dy) < Math.abs(e.clientX - x0)) return;
        pris = true;
      }
      const el = ref.current;
      if (el === null) return;
      el.style.transition = 'none';
      el.style.transform = `translateY(${String(Math.max(-70, Math.min(0, pret ? dy : dy / 5)))}px)`;
      if (pret && dy < -COURSE !== engage) {
        engage = !engage;
        vibrer(engage ? 16 : 6);
      }
    };
    const nettoyer = () => {
      window.removeEventListener('pointermove', bouger);
      window.removeEventListener('pointerup', lacher);
      window.removeEventListener('pointercancel', annuler);
      fin.current = null;
      if (ref.current) {
        ref.current.style.transition = '';
        ref.current.style.transform = '';
      }
    };
    const annuler = (e: PointerEvent) => {
      if (e.pointerId === pointerId) nettoyer();
    };
    const lacher = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return;
      const dy = e.clientY - y0;
      nettoyer();
      const sec = dy < -26 && e.timeStamp - t0 < 220;
      if (pris && pret && (dy < -COURSE || sec)) action.current();
    };
    window.addEventListener('pointermove', bouger);
    window.addEventListener('pointerup', lacher);
    window.addEventListener('pointercancel', annuler);
    fin.current = nettoyer;
  };

  return { ref, onPointerDown };
}
