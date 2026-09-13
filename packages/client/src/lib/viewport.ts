/**
 * Étroit ou large : la seule question de mise en page que le JavaScript pose.
 *
 * Presque tout se règle en CSS, et c'est mieux ainsi. Une chose ne le peut pas :
 * la ligne de saisie du duel. Sur écran large elle vit **dans** la grille, à la
 * place exacte que la proposition prendra ; au téléphone elle doit descendre
 * dans une barre collée en bas, sous le pouce, pendant que les deux pistes
 * défilent au-dessus. Dessiner les deux et en cacher une en CSS dupliquerait
 * l'état du brouillon — deux composants, deux propositions en cours, et celle
 * qui part n'est pas celle qu'on voit. Il faut donc n'en rendre qu'une, et donc
 * savoir en JavaScript de quel côté on est.
 *
 * Le seuil est `1024px`, exactement celui du `lg:` de la feuille de style : deux
 * seuils différents feraient apparaître la barre alors que la grille garde
 * encore sa ligne.
 */

import { useEffect, useState } from 'react';

const NARROW = '(max-width: 1023px)';

/**
 * Le second seuil, celui des pistes.
 *
 * `767px`, exactement le `md:` de la feuille de style, parce que c'est lui qui
 * décide si les deux pistes tiennent côte à côte. Il ne se confond pas avec
 * `NARROW` : un téléphone couché (844 px) descend la ligne de saisie dans la
 * barre du pouce **et** garde ses deux colonnes — la tension du mode simultané
 * tient à les voir ensemble, on ne la sacrifie pas tant que la largeur existe.
 */
const TABBED = '(max-width: 767px)';

function lire(requete: string): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia(requete).matches;
}

function useMedia(requete: string): boolean {
  const [actif, setActif] = useState(() => lire(requete));

  useEffect(() => {
    const query = window.matchMedia(requete);
    const onChange = () => setActif(query.matches);
    query.addEventListener('change', onChange);
    // La rotation du téléphone se voit ici : on relit une fois à l'abonnement.
    onChange();
    return () => query.removeEventListener('change', onChange);
  }, [requete]);

  return actif;
}

/** Vrai quand la ligne de saisie doit descendre dans la barre du pouce. */
export function useCompact(): boolean {
  return useMedia(NARROW);
}

/** Vrai quand les deux pistes ne tiennent plus côte à côte : on les met en onglets. */
export function useTabbedTracks(): boolean {
  return useMedia(TABBED);
}
