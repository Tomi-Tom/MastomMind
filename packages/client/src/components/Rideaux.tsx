/**
 * Les deux moitiés d'un même mouvement.
 *
 * Le hub finit sur l'écrasement du tube ; le jeu commence par l'inverse, et
 * repart par le même geste en sens contraire. Même durée, même courbe : le
 * passage d'un écran à l'autre cesse d'être un chargement pour devenir un
 * geste. Le rideau lui-même appartient au paquet commun (`<Rideau sens />`,
 * 320 ms) ; ce composant ne fait que décider **quand** chacun des deux joue.
 *
 * L'ouverture est immédiate : on arrive, le point se rouvre en plein écran.
 *
 * La fermeture demande un détour. Le paquet la déclenche par `surDepart` sur
 * `<LienArcade>` — mais les deux écrans qui portent ce lien dans MastomMind,
 * `<DosDeBoite>` et `<EcranFin>`, le posent eux-mêmes et ne transmettent pas
 * cette propriété. On écoute donc le clic au niveau du document, sur la classe
 * que le paquet donne à son lien. C'est un contournement, et il est écrit ici
 * plutôt que dans le paquet, qui est en lecture seule.
 *
 * Deux gardes valent d'être lus :
 *  - seul le clic gauche nu ferme le rideau. Un clic milieu, un Ctrl+clic ou
 *    un « ouvrir dans un nouvel onglet » laissent la page en place : lui poser
 *    un rideau noir définitif serait éteindre le jeu pour rien.
 *  - on ne démonte jamais le rideau de fermeture. Le navigateur charge le hub
 *    pendant qu'il se ferme ; le retirer rallumerait le jeu en pleine
 *    navigation.
 */

import { Rideau } from '@tombp/arcade';
import { useEffect, useState } from 'react';

/** La classe que `@tombp/arcade` donne à son lien de retour. */
const LIEN_ARCADE = 'a.arcade-lien';

export function Rideaux() {
  const [depart, setDepart] = useState(false);

  useEffect(() => {
    const surClic = (event: MouseEvent) => {
      if (event.defaultPrevented) return;
      if (event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const cible = event.target;
      if (!(cible instanceof Element)) return;
      if (cible.closest(LIEN_ARCADE) === null) return;
      setDepart(true);
    };

    document.addEventListener('click', surClic);
    return () => document.removeEventListener('click', surClic);
  }, []);

  return depart ? <Rideau sens="fermeture" /> : <Rideau sens="ouverture" />;
}
