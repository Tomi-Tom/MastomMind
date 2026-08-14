/**
 * Joueur automatique.
 *
 * Le robot ne décide qu'à partir d'une `GameView` : exactement ce qu'un humain
 * assis à sa place verrait. Il ne peut donc pas tricher — le code cherché ne
 * figure pas dans sa vue (R98) — et il ne réimplémente aucune règle : il
 * marque avec la même fonction `mark` que le moteur.
 *
 * L'heuristique est honnête et tient en une phrase : **il maintient l'ensemble
 * des codes encore compatibles avec tous les indices reçus, et en joue un au
 * hasard.** C'est simple, c'est correct, et c'est exactement ce que fait un bon
 * joueur humain. On s'arrête là volontairement : un solveur minimax
 * transformerait le duel en course de clics (H4).
 *
 * Deux propriétés en découlent, et les tests s'appuient dessus :
 *  - le code cherché est toujours dans l'ensemble, puisqu'il est compatible
 *    avec ses propres marques ; un ensemble vide dénonce un bug de `mark` ;
 *  - l'ensemble décroît strictement à chaque proposition non trouvée, puisque
 *    la proposition jouée en est elle-même écartée.
 *
 * La mémoire est **explicite et passée par l'appelant** plutôt que cachée dans
 * une fermeture : elle reste du JSON, le serveur peut la ranger à côté de la
 * table, et un robot qui reprend une partie après redémarrage repart d'un
 * ensemble exact. Sans mémoire, le robot reste correct — il refiltre tout
 * depuis le début — mais paie l'énumération à chaque coup.
 */

import { mark } from './mark.js';
import { randomCode } from './rules.js';
import type { Action, Attempt, Rng, RoomOptions } from './types.js';
import type { GameView } from './views.js';

/**
 * Ensemble des codes encore compatibles.
 *
 * Les codes sont encodés en base `couleurs` : un entier par code plutôt qu'un
 * tableau. Sur la plus grande configuration (6 colonnes, 8 couleurs) l'ensemble
 * de départ compte 262 144 codes ; en tableaux, le seul coût de construction
 * dépasserait celui de la partie entière.
 */
export interface BotMemory {
  readonly colonnes: number;
  readonly couleurs: number;
  readonly doublons: boolean;
  /** Propositions déjà intégrées : au-delà, il reste à filtrer. */
  readonly used: number;
  /** Codes compatibles, encodés en base `couleurs`. */
  readonly candidates: readonly number[];
}

/** Décode un candidat dans un tampon réutilisé : zéro allocation en boucle. */
function decodeInto(value: number, colonnes: number, couleurs: number, buffer: number[]): number[] {
  let rest = value;
  for (let index = colonnes - 1; index >= 0; index -= 1) {
    buffer[index] = rest % couleurs;
    rest = Math.floor(rest / couleurs);
  }
  return buffer;
}

/** Décode un candidat dans un tableau neuf, prêt à être joué. */
export function decodeCandidate(value: number, options: RoomOptions): number[] {
  return decodeInto(value, options.colonnes, options.couleurs, new Array<number>(options.colonnes));
}

/** Vrai si le code encodé répète une couleur : interdit quand `doublons` est faux (R24). */
function hasRepeat(value: number, colonnes: number, couleurs: number): boolean {
  let rest = value;
  let seen = 0;
  for (let index = 0; index < colonnes; index += 1) {
    const bit = 1 << rest % couleurs;
    if ((seen & bit) !== 0) return true;
    seen |= bit;
    rest = Math.floor(rest / couleurs);
  }
  return false;
}

/** Ensemble de départ : tous les codes que les options autorisent. */
export function createMemory(options: RoomOptions): BotMemory {
  const { colonnes, couleurs, doublons } = options;
  const total = couleurs ** colonnes;
  const candidates: number[] = [];
  for (let value = 0; value < total; value += 1) {
    if (!doublons && hasRepeat(value, colonnes, couleurs)) continue;
    candidates.push(value);
  }
  return { colonnes, couleurs, doublons, used: 0, candidates };
}

/**
 * La mémoire décrit-elle encore la série en cours ?
 *
 * Les options peuvent avoir changé (nouveau match), ou la manche avoir été
 * remise à zéro — auquel cas `used` dépasse le nombre de propositions visibles.
 * Dans les deux cas on repart d'un ensemble neuf : une mémoire douteuse est
 * pire qu'une mémoire absente.
 */
function fits(memory: BotMemory, view: GameView): boolean {
  return (
    memory.colonnes === view.options.colonnes &&
    memory.couleurs === view.options.couleurs &&
    memory.doublons === view.options.doublons &&
    memory.used <= view.myAttempts.length
  );
}

/** Ne garde que les codes qui auraient produit exactement les marques reçues. */
function filter(
  candidates: readonly number[],
  attempt: Attempt,
  colonnes: number,
  couleurs: number,
): number[] {
  const buffer = new Array<number>(colonnes).fill(0);
  const kept: number[] = [];
  for (const value of candidates) {
    const code = decodeInto(value, colonnes, couleurs, buffer);
    const result = mark(code, attempt.guess);
    if (result.exact === attempt.mark.exact && result.colour === attempt.mark.colour) {
      kept.push(value);
    }
  }
  return kept;
}

/** Intègre les propositions que la mémoire n'a pas encore vues. */
export function refineMemory(memory: BotMemory, view: GameView): BotMemory {
  const base = fits(memory, view) ? memory : createMemory(view.options);
  let candidates = base.candidates;
  for (let index = base.used; index < view.myAttempts.length; index += 1) {
    const attempt = view.myAttempts[index];
    if (attempt === undefined) break;
    candidates = filter(candidates, attempt, base.colonnes, base.couleurs);
  }
  return { ...base, used: view.myAttempts.length, candidates };
}

export interface BotGuess {
  guess: number[];
  memory: BotMemory;
}

/**
 * Choisit une proposition, et rend la mémoire à repasser au coup suivant.
 *
 * Le tirage uniforme dans l'ensemble compatible est le point important : jouer
 * systématiquement le premier candidat rendrait le robot prévisible et, sur les
 * petites configurations, toujours identique à lui-même.
 */
export function chooseGuess(view: GameView, rng: Rng, memory?: BotMemory): BotGuess {
  const refined = refineMemory(memory ?? createMemory(view.options), view);
  if (refined.candidates.length === 0) {
    // Le code cherché est compatible avec ses propres marques : il ne peut pas
    // avoir été écarté. Un ensemble vide dénonce un marquage incohérent, donc
    // un bug du moteur — on refuse de le masquer par un coup au hasard.
    throw new Error('aucun code compatible avec les indices reçus : marquage incohérent');
  }
  const pick = refined.candidates[rng.nextInt(refined.candidates.length)];
  if (pick === undefined) {
    throw new Error('tirage hors bornes dans l’ensemble compatible');
  }
  return { guess: decodeCandidate(pick, view.options), memory: refined };
}

export interface BotStep {
  /** `null` quand le robot n'a rien à jouer : il attend l'adversaire. */
  action: Action | null;
  /** Mémoire à conserver pour le prochain appel ; `null` quand elle est périmée. */
  memory: BotMemory | null;
}

/**
 * Action à envoyer au moteur pour le compte du robot.
 *
 * On suit l'ordre de la vue et rien d'autre : composer si c'est demandé,
 * proposer si c'est ouvert, enchaîner sinon. Le robot ne devine jamais qu'il a
 * le droit de jouer, il le lit.
 */
export function chooseAction(view: GameView, rng: Rng, memory?: BotMemory): BotStep {
  if (view.canSubmitCode) {
    // Le robot compose pour lui-même : ce n'est pas le moteur qui tire un code
    // à la place d'un joueur (R145).
    return { action: { type: 'submit-code', code: randomCode(view.options, rng) }, memory: null };
  }
  if (view.canGuess) {
    const chosen = chooseGuess(view, rng, memory);
    return { action: { type: 'guess', guess: chosen.guess }, memory: chosen.memory };
  }
  if (view.canReady) {
    // La manche est finie : la mémoire porte sur un code désormais révélé.
    return { action: { type: 'ready' }, memory: null };
  }
  return { action: null, memory: memory ?? null };
}
