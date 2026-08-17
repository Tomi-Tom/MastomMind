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

function read(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia(NARROW).matches;
}

/** Vrai quand l'écran est trop étroit pour poser les deux pistes côte à côte. */
export function useCompact(): boolean {
  const [compact, setCompact] = useState(read);

  useEffect(() => {
    const query = window.matchMedia(NARROW);
    const onChange = () => setCompact(query.matches);
    query.addEventListener('change', onChange);
    // La rotation du téléphone se voit ici : on relit une fois à l'abonnement.
    onChange();
    return () => query.removeEventListener('change', onChange);
  }, []);

  return compact;
}
