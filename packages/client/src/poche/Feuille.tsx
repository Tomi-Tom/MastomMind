/** Une feuille qui monte du bas : ce qu'on consulte, puis qu'on range. */

import { useEffect, useRef, type JSX, type ReactNode } from 'react';

import { useRetour } from '../lib/telephone.js';

export function Feuille({
  titre,
  onFermer,
  children,
}: {
  titre: string;
  onFermer: () => void;
  children: ReactNode;
}): JSX.Element {
  const panneau = useRef<HTMLDivElement>(null);
  useRetour(true, onFermer);
  useEffect(() => {
    panneau.current?.focus({ preventScroll: true });
  }, []);
  return (
    <>
      <div className="carnet-voile" aria-hidden="true" onClick={onFermer} />
      <div
        ref={panneau}
        tabIndex={-1}
        className="carnet-panneau carnet-panneau--poche"
        role="dialog"
        aria-modal="true"
        aria-label={titre}
        onKeyDown={(event) => {
          if (event.key === 'Escape') onFermer();
        }}
      >
        <header className="carnet-tete">
          <span>{titre}</span>
          <button type="button" className="carnet-fermer" onClick={onFermer} aria-label="Fermer">
            ×
          </button>
        </header>
        {children}
      </div>
    </>
  );
}
