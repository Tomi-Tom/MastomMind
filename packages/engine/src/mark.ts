/**
 * Le marquage. C'est LE cœur du jeu : tout le reste en découle.
 *
 * `mark` est pure et publique (R25, D4). Elle ne connaît ni les options, ni le
 * siège, ni l'historique, ni l'horloge (R28), et ne modifie rien de ce qu'on
 * lui passe (R29). On l'expose comme API de premier rang parce que c'est la
 * fonction que tout le monde voudra tester, rejouer et réutiliser.
 *
 * Le piège absolu, ce sont les doublons : une couleur jouée deux fois ne
 * rapporte pas deux indices si le code ne la contient qu'une fois. La
 * définition retenue est exactement celle des règles (R26, R27) :
 *
 *   exact  = #{ i | guess[i] === code[i] }
 *   total  = Σ_c min(occurrences de c dans guess, occurrences de c dans code)
 *   colour = total - exact
 *
 * `total` se calcule sans compter deux fois : on remplit un compteur par
 * couleur avec le code, puis chaque case de la proposition consomme une unité
 * si et seulement si il en reste. Consommer, c'est exactement prendre le
 * minimum, colonne par colonne.
 */

import type { Mark } from './types.js';

/**
 * Marque une proposition contre un code.
 *
 * Lève `RangeError` — et non `IllegalActionError` — si les entrées ne décrivent
 * pas deux suites de couleurs de même longueur : ce n'est pas un coup refusé,
 * c'est un appel fautif. La légalité d'une action, elle, est vérifiée en amont
 * par `rules.validateSequence` (R110, R111).
 */
export function mark(code: readonly number[], guess: readonly number[]): Mark {
  const length = code.length;
  if (guess.length !== length) {
    throw new RangeError(
      `mark : longueurs différentes (${String(length)} et ${String(guess.length)})`,
    );
  }

  // Première passe : bien placés, et amplitude des index de couleur.
  //
  // On compte ensuite dans un tableau plat plutôt que dans une `Map`. Le robot
  // filtre l'ensemble des codes encore compatibles à chaque proposition, ce qui
  // appelle `mark` des centaines de milliers de fois par manche : deux `Map`
  // par appel coûteraient plus cher que tout le reste du moteur réuni.
  let exact = 0;
  let highest = -1;
  for (let index = 0; index < length; index += 1) {
    const secret = code[index];
    const tried = guess[index];
    // Un code n'a jamais de trou (R8, H2) : une case vide est un bug d'appelant.
    if (secret === undefined || tried === undefined) {
      throw new RangeError('mark : tableau troué, un code est toujours plein (R8)');
    }
    // Une couleur est un index entier positif ou nul (R4). Le tableau de
    // comptage s'appuie dessus : une valeur négative ou fractionnaire le
    // corromprait silencieusement.
    if (!Number.isInteger(secret) || secret < 0 || !Number.isInteger(tried) || tried < 0) {
      throw new RangeError('mark : une couleur est un entier positif ou nul (R4)');
    }
    if (secret === tried) exact += 1;
    if (secret > highest) highest = secret;
    if (tried > highest) highest = tried;
  }

  const counts = new Array<number>(highest + 1).fill(0);
  for (const secret of code) {
    counts[secret] = (counts[secret] ?? 0) + 1;
  }

  let total = 0;
  for (const tried of guess) {
    const left = counts[tried] ?? 0;
    if (left > 0) {
      counts[tried] = left - 1;
      total += 1;
    }
  }

  // `total` compte toutes les couleurs communes, bien placées comprises ; les
  // bien placés sont déjà annoncés à part, on ne les compte pas deux fois.
  return { exact, colour: total - exact };
}

/**
 * Vrai si la proposition est le code cherché.
 *
 * `exact === colonnes` est le seul critère de découverte (R52, R70, R81) : la
 * réciproque est immédiate, une proposition qui a toutes ses colonnes bien
 * placées est le code.
 */
export function isCracked(mark: Mark, colonnes: number): boolean {
  return mark.exact === colonnes;
}

/** Indices non attribués, affichés en dernier et en neutre par le client (R34). */
export function blanks(mark: Mark, colonnes: number): number {
  return colonnes - mark.exact - mark.colour;
}
