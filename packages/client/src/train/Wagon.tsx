/**
 * La scène 16:9 et le wagon-restaurant, décor commun du salon et de la table.
 *
 * Le salon et la partie se tiennent dans le même wagon, à la même table : la
 * nappe, la fenêtre et la lumière ne bougent pas d'un écran à
 * l'autre. Seule la fenêtre change : au salon, le train attend à quai (gare de
 * l'Est, 20 h 05) ; dès que le match part, le paysage défile.
 *
 * Paliers :
 * - Économie : paysage et lumière immobiles ;
 * - Équilibré : collines proches et poteaux qui défilent, ombres des poteaux
 *   qui balaient la nappe ;
 * - Splendide : trois plans de paysage, et le wagon bat la mesure des rails.
 *
 * Tout ce qui bouge est un calque déplacé par `transform`, jamais repeint ; la
 * lumière est cuite dans la nappe (`textures.ts`).
 */

import { useEffect, useLayoutEffect, useRef, type CSSProperties, type JSX, type ReactNode } from 'react';

import { useQualite } from '../lib/qualite/index.js';
import { useCadre } from './geometrie.js';
import { NAPPE_H, texturesWagon, toileNappe } from './textures.js';

/** La scène 1920 × 1080, mise à l'échelle et centrée dans la fenêtre. */
export function Scene({
  className = '',
  children,
  label,
}: {
  className?: string;
  children: ReactNode;
  label?: string;
}): JSX.Element {
  const cadre = useCadre();
  const style = {
    transform: `translate(${cadre.ox.toFixed(2)}px, ${cadre.oy.toFixed(2)}px) scale(${cadre.echelle.toFixed(5)})`,
  } as CSSProperties;
  return (
    <div className={`tr-cadre ${className}`} aria-label={label}>
      <div className="tr-scene" style={style}>
        {children}
      </div>
    </div>
  );
}

/** La nappe peinte, recopiée depuis la peinture gardée pour la page. */
function Nappe({ miroir = '' }: { miroir?: '' | 'bas' | 'g' | 'd' }): JSX.Element {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    let annule = false;
    const copier = () => {
      const src = toileNappe();
      const c = ref.current;
      if (annule || src === null || c === null) return;
      c.width = src.width;
      c.height = src.height;
      const x = c.getContext('2d');
      x?.drawImage(src, 0, 0);
      // Le reflet du bas ne répète pas le monogramme : un pan uni le recouvre.
      if (miroir === 'bas') x?.drawImage(src, 700, 0, 120, src.height, 900, 0, 120, src.height);
      document.documentElement.dataset.nappe = 'cuite';
    };
    // Le monogramme est en Antonio : on attend la police, sans bloquer.
    const fonts = typeof document !== 'undefined' ? document.fonts : undefined;
    if (fonts && fonts.status !== 'loaded') {
      void fonts.load('600 34px "Antonio"').catch(() => undefined).then(copier);
    } else copier();
    return () => {
      annule = true;
    };
  }, [miroir]);
  return <canvas ref={ref} className={`wg-nappe${miroir === '' ? '' : ` wg-nappe--${miroir}`}`} width={1920} height={NAPPE_H} aria-hidden="true" />;
}

export interface WagonProps {
  /** Vrai dès que le match est parti : le paysage défile. Faux au salon : le quai. */
  roule: boolean;
  /** Une scène plein écran passe devant : la table se fige et se cache. */
  cache?: boolean;
  children: ReactNode;
  label: string;
}

export function Wagon({ roule, cache = false, children, label }: WagonProps): JSX.Element {
  const { palier, mouvement } = useQualite();
  useEffect(() => texturesWagon(), []);
  const vivant = mouvement === 'plein' && palier !== 'bas' && roule;

  const { ox, oy } = useCadre();

  return (
    <Scene className={`wagon${cache ? ' wagon--cache' : ''}`} label={label}>
      <div className="wg-mur" aria-hidden="true" />
      <Nappe />
      {oy > 1 && <Nappe miroir="bas" />}
      {ox > 1 && (
        <>
          <Nappe miroir="g" />
          <Nappe miroir="d" />
        </>
      )}
      {vivant && (
        <div className="wg-ombres" aria-hidden="true">
          <i />
        </div>
      )}
      <div className="wg-fenetre" aria-hidden="true">
        {roule ? (
          <div className={`wg-paysage${vivant ? ' wg-paysage--file' : ''}`} data-palier-paysage={palier}>
            <div className="wg-soleil" />
            <div className="wg-couche wg-c1" />
            <div className="wg-couche wg-c2" />
            <div className="wg-couche wg-c3" />
          </div>
        ) : (
          <div className="wg-quai" />
        )}
        <div className="wg-vitre" />
        <div className="wg-rideau wg-rideau--g" />
        <div className="wg-rideau wg-rideau--d" />
      </div>
      <div className="wg-plaque" aria-hidden="true">
        Il est dangereux de se pencher au dehors
      </div>
      <div className={`wg-tremble${vivant && palier === 'haut' ? ' wg-tremble--rails' : ''}`}>
        {children}
      </div>
    </Scene>
  );
}
