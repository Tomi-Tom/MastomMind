/**
 * Joueur automatique.
 *
 * Le robot ne décide qu'à partir d'une `GameView` : exactement ce qu'un humain
 * assis à sa place verrait. Il ne peut donc pas tricher — le code cherché ne
 * figure pas dans sa vue (R98) — et il ne réimplémente aucune règle : il
 * marque selon la définition de `mark` (R26, R27), dans une version sans
 * allocation que les tests comparent à l'originale.
 *
 * L'heuristique de base tient en une phrase : **il maintient l'ensemble des
 * codes encore compatibles avec tous les indices reçus, et en joue un au
 * hasard.** C'est presque optimal (4,6 essais en 4 × 6, contre 4,5 pour
 * Knuth) : c'est le niveau `redoutable`. Les niveaux `joueur` et `debutant`
 * raisonnent moins bien — oublis de contraintes, erreurs plausibles — et tous
 * réfléchissent comme un humain, de 8 à 40 s par essai (`botThinkMs`). Un robot
 * qui joue toutes les 0,7 s gagnait le duel simultané avant que l'humain ait
 * posé son troisième pion (audit du 13 novembre, P1-2).
 *
 * Deux propriétés en découlent, et les tests s'appuient dessus :
 *  - le code cherché est toujours dans l'ensemble, puisqu'il est compatible
 *    avec ses propres marques ; un ensemble vide dénonce un bug de `mark` ;
 *  - l'ensemble décroît strictement à chaque proposition non trouvée, puisque
 *    la proposition jouée en est elle-même écartée ;
 *  - un robot distrait choisit dans un sur-ensemble de l'ensemble exact : il
 *    peut se tromper, jamais se bloquer.
 *
 * La mémoire est **explicite et passée par l'appelant** plutôt que cachée dans
 * une fermeture : elle reste du JSON, le serveur peut la ranger à côté de la
 * table, et un robot qui reprend une partie après redémarrage repart d'un
 * ensemble exact. Sans mémoire, le robot reste correct — il refiltre tout
 * depuis le début — mais paie l'énumération à chaque coup.
 */

import { BOT_PACE } from './pacing.js';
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

/**
 * Marquage rapide, réservé au filtrage du robot.
 *
 * Même définition que `mark` (R26, R27), sans les contrôles d'entrée — les
 * codes énumérés ici sont valides par construction — et sans allocation : le
 * compteur de couleurs est un tampon réutilisé. Le robot appelle cette
 * fonction des centaines de milliers de fois par manche en 6 × 8 ; `mark`, qui
 * vérifie chaque case et alloue son compteur, y passait l'essentiel du temps.
 * Un test compare les deux sur tout l'espace 4 × 6 et un échantillon 6 × 8.
 *
 * Rend `exact * 16 + colour` : une seule comparaison d'entiers par candidat.
 */
export function packedMark(
  code: readonly number[],
  guess: readonly number[],
  counts: Int8Array,
): number {
  const length = code.length;
  counts.fill(0);
  let exact = 0;
  for (let index = 0; index < length; index += 1) {
    const secret = code[index] as number;
    if (secret === guess[index]) exact += 1;
    counts[secret] = (counts[secret] as number) + 1;
  }
  let total = 0;
  for (let index = 0; index < length; index += 1) {
    const tried = guess[index] as number;
    const left = counts[tried] as number;
    if (left > 0) {
      counts[tried] = left - 1;
      total += 1;
    }
  }
  return exact * 16 + (total - exact);
}

/** Tampon de comptage assez grand pour toutes les couleurs permises (R15 : 8 au plus). */
function countsFor(couleurs: number): Int8Array {
  return new Int8Array(Math.max(16, couleurs));
}

/** Ne garde que les codes qui auraient produit exactement les marques reçues. */
function filter(
  candidates: readonly number[],
  attempts: readonly Attempt[],
  colonnes: number,
  couleurs: number,
): number[] {
  if (attempts.length === 0) return [...candidates];
  const buffer = new Array<number>(colonnes).fill(0);
  const counts = countsFor(couleurs);
  const wanted = attempts.map((attempt) => attempt.mark.exact * 16 + attempt.mark.colour);
  const kept: number[] = [];
  for (const value of candidates) {
    const code = decodeInto(value, colonnes, couleurs, buffer);
    let fits = true;
    for (let index = 0; index < attempts.length; index += 1) {
      const attempt = attempts[index] as Attempt;
      if (packedMark(code, attempt.guess, counts) !== wanted[index]) {
        fits = false;
        break;
      }
    }
    if (fits) kept.push(value);
  }
  return kept;
}

/** Intègre les propositions que la mémoire n'a pas encore vues. */
export function refineMemory(memory: BotMemory, view: GameView): BotMemory {
  const base = fits(memory, view) ? memory : createMemory(view.options);
  const fresh = view.myAttempts.slice(base.used);
  const candidates = filter(base.candidates, fresh, base.colonnes, base.couleurs);
  return { ...base, used: view.myAttempts.length, candidates };
}

/* ------------------------------------------------------------------ */
/* Niveaux                                                             */
/* ------------------------------------------------------------------ */

/**
 * Les trois niveaux du robot, choisis au salon.
 *
 * Ils ne se distinguent **pas** par la vitesse — tous réfléchissent de 8 à
 * 40 s, comme un humain (voir `BOT_PACE`) — mais par la **qualité du
 * raisonnement** :
 *
 *  - `debutant` perd de vue plus d'une marque ancienne sur deux et commet
 *    près d'une fois sur trois une erreur plausible : un pion changé dans un
 *    code par ailleurs raisonné. Environ 7 essais en 4 × 6, et il lui arrive
 *    de ne pas trouver ;
 *  - `joueur` laisse échapper une marque ancienne sur deux environ, et se
 *    trompe d'un pion une fois sur dix — les erreurs les plus courantes à la
 *    table. Environ 6 essais en 4 × 6, comme un humain qui raisonne à la main ;
 *  - `redoutable` ne joue que des codes compatibles avec **toutes** ses
 *    marques : c'est l'ancien robot, ralenti. 4,6 essais en 4 × 6.
 *
 * La dernière marque reçue n'est jamais oubliée : on vient de la lire.
 */
export type BotLevel = 'debutant' | 'joueur' | 'redoutable';

export const BOT_LEVELS: readonly BotLevel[] = ['debutant', 'joueur', 'redoutable'];

/** Le niveau d'un robot installé sans précision. */
export const DEFAULT_BOT_LEVEL: BotLevel = 'joueur';

export interface BotProfile {
  /** Probabilité d'oublier chacune des marques anciennes, à chaque essai. */
  forget: number;
  /** Probabilité de changer un pion du code raisonné : l'erreur plausible. */
  slip: number;
  /** Multiplicateur de la réflexion. */
  tempo: number;
}

export const BOT_PROFILES: Readonly<Record<BotLevel, BotProfile>> = {
  debutant: { forget: 0.6, slip: 0.3, tempo: 0.9 },
  joueur: { forget: 0.45, slip: 0.1, tempo: 1 },
  redoutable: { forget: 0, slip: 0, tempo: 1 },
};

export function isBotLevel(value: unknown): value is BotLevel {
  return BOT_LEVELS.some((level) => level === value);
}

/** Un tirage de probabilité `p` sur le `Rng` injecté (R143). */
function chance(rng: Rng, p: number): boolean {
  if (p <= 0) return false;
  return rng.nextInt(1_000_000) < p * 1_000_000;
}

/** Encode un code en base `couleurs`, comme les candidats. */
function encode(code: readonly number[], couleurs: number): number {
  let value = 0;
  for (const colour of code) value = value * couleurs + colour;
  return value;
}

/** Tous les codes permis, dans l'ordre de l'énumération. */
function universe(view: GameView): readonly number[] {
  return createMemory(view.options).candidates;
}

/**
 * Les candidats tels qu'un joueur distrait les voit.
 *
 * Chaque marque ancienne peut lui échapper ; l'ensemble obtenu contient donc
 * toujours l'ensemble exact, et donc toujours le code cherché.
 */
function distractedPool(
  view: GameView,
  exact: BotMemory,
  profile: BotProfile,
  rng: Rng,
): readonly number[] {
  const attempts = view.myAttempts;
  if (profile.forget <= 0 || attempts.length < 2) return exact.candidates;
  const kept: Attempt[] = [];
  attempts.forEach((attempt, index) => {
    const latest = index === attempts.length - 1;
    if (latest || !chance(rng, profile.forget)) kept.push(attempt);
  });
  if (kept.length === attempts.length) return exact.candidates;
  return filter(universe(view), kept, exact.colonnes, exact.couleurs);
}

/**
 * L'erreur plausible : un pion changé, dans les règles de la table.
 *
 * Sans doublons, la couleur de remplacement est prise parmi celles que le code
 * n'emploie pas encore (R24). Rend `null` quand aucun changement n'est permis.
 */
function slipped(guess: readonly number[], options: RoomOptions, rng: Rng): number[] | null {
  const column = rng.nextInt(guess.length);
  const current = guess[column];
  const allowed: number[] = [];
  for (let colour = 0; colour < options.couleurs; colour += 1) {
    if (colour === current) continue;
    if (!options.doublons && guess.includes(colour)) continue;
    allowed.push(colour);
  }
  if (allowed.length === 0) return null;
  const next = [...guess];
  next[column] = allowed[rng.nextInt(allowed.length)] as number;
  return next;
}

export interface BotGuess {
  guess: number[];
  memory: BotMemory;
}

/**
 * Choisit une proposition, et rend la mémoire à repasser au coup suivant.
 *
 * La mémoire reste **exacte** quel que soit le niveau : c'est le raisonnement
 * qui est imparfait, pas la feuille de marques. Au niveau `redoutable`, le
 * tirage est uniforme dans l'ensemble compatible et consomme le `Rng`
 * exactement comme avant : les parties rejouées à graine égale (R144) ne
 * changent pas.
 *
 * Le robot ne rejoue jamais une proposition déjà faite : même distrait, on
 * relit sa propre colonne.
 */
export function chooseGuess(
  view: GameView,
  rng: Rng,
  memory?: BotMemory,
  level: BotLevel = 'redoutable',
): BotGuess {
  const refined = refineMemory(memory ?? createMemory(view.options), view);
  if (refined.candidates.length === 0) {
    // Le code cherché est compatible avec ses propres marques : il ne peut pas
    // avoir été écarté. Un ensemble vide dénonce un marquage incohérent, donc
    // un bug du moteur — on refuse de le masquer par un coup au hasard.
    throw new Error('aucun code compatible avec les indices reçus : marquage incohérent');
  }
  const profile = BOT_PROFILES[level];
  if (profile.forget <= 0 && profile.slip <= 0) {
    const pick = refined.candidates[rng.nextInt(refined.candidates.length)];
    if (pick === undefined) {
      throw new Error('tirage hors bornes dans l’ensemble compatible');
    }
    return { guess: decodeCandidate(pick, view.options), memory: refined };
  }

  const couleurs = view.options.couleurs;
  const played = new Set(view.myAttempts.map((attempt) => encode(attempt.guess, couleurs)));
  const pool = distractedPool(view, refined, profile, rng);
  let pick: number | undefined;
  // Quelques tirages suffisent : les codes déjà joués sont une infime partie
  // de l'ensemble, sauf en toute fin de manche.
  for (let tries = 0; tries < 8 && pick === undefined; tries += 1) {
    const value = pool[rng.nextInt(pool.length)];
    if (value !== undefined && !played.has(value)) pick = value;
  }
  pick ??= refined.candidates.find((value) => !played.has(value)) ?? refined.candidates[0];
  if (pick === undefined) throw new Error('tirage hors bornes dans l’ensemble compatible');
  let guess = decodeCandidate(pick, view.options);

  if (chance(rng, profile.slip)) {
    const other = slipped(guess, view.options, rng);
    if (other !== null && !played.has(encode(other, couleurs))) guess = other;
  }
  return { guess, memory: refined };
}

/* ------------------------------------------------------------------ */
/* Réflexion                                                           */
/* ------------------------------------------------------------------ */

/** Un tirage log-normal de médiane `median`, borné. */
function logNormal(rng: Rng, median: number, sigma: number, min: number, max: number): number {
  const scale = 1 << 30;
  const u1 = (rng.nextInt(scale) + 0.5) / scale;
  const u2 = (rng.nextInt(scale) + 0.5) / scale;
  const normal = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  const value = median * Math.exp(sigma * normal);
  return Math.round(Math.min(max, Math.max(min, value)));
}

export interface BotThought {
  /** Temps de réflexion avant d'agir, en millisecondes. */
  ms: number;
  /** Mémoire mise à jour : à ranger, elle évite de refiltrer au moment de jouer. */
  memory: BotMemory | null;
}

/**
 * Combien de temps le robot réfléchit avant l'action que sa vue réclame.
 *
 * Pour une proposition, la médiane croît avec le logarithme du nombre de codes
 * encore compatibles : 8 s quand il n'en reste qu'un, environ 30 s quand il en
 * reste deux cents. Le premier essai d'une manche, sans information, s'ouvre en
 * une douzaine de secondes. Le tout est bruité (log-normale) et borné de 8 à
 * 40 s. Le niveau ne change le tempo qu'à la marge : c'est le raisonnement qui
 * fait la différence.
 */
export function botThinkMs(
  view: GameView,
  rng: Rng,
  level: BotLevel = DEFAULT_BOT_LEVEL,
  memory?: BotMemory,
): BotThought {
  const tempo = BOT_PROFILES[level].tempo;
  const { sigma } = BOT_PACE;
  if (view.canSubmitCode) {
    const ms = logNormal(rng, BOT_PACE.composeMs * tempo, sigma, BOT_PACE.composeMinMs, BOT_PACE.composeMaxMs);
    return { ms, memory: memory ?? null };
  }
  if (view.canGuess) {
    if (view.myAttempts.length === 0) {
      const ms = logNormal(rng, BOT_PACE.openingMs * tempo, sigma, BOT_PACE.guessMinMs, BOT_PACE.guessMaxMs);
      return { ms, memory: memory ?? null };
    }
    const refined = refineMemory(memory ?? createMemory(view.options), view);
    const bits = Math.log2(Math.max(1, refined.candidates.length));
    const median = (BOT_PACE.guessBaseMs + BOT_PACE.guessPerBitMs * bits) * tempo;
    const ms = logNormal(rng, median, sigma, BOT_PACE.guessMinMs, BOT_PACE.guessMaxMs);
    return { ms, memory: refined };
  }
  if (view.canReady) {
    const ms = logNormal(rng, BOT_PACE.readyMs, sigma, BOT_PACE.readyMinMs, BOT_PACE.readyMaxMs);
    return { ms, memory: null };
  }
  return { ms: 0, memory: memory ?? null };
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
export function chooseAction(
  view: GameView,
  rng: Rng,
  memory?: BotMemory,
  level: BotLevel = 'redoutable',
): BotStep {
  if (view.canSubmitCode) {
    // Le robot compose pour lui-même : ce n'est pas le moteur qui tire un code
    // à la place d'un joueur (R145).
    return { action: { type: 'submit-code', code: randomCode(view.options, rng) }, memory: null };
  }
  if (view.canGuess) {
    const chosen = chooseGuess(view, rng, memory, level);
    return { action: { type: 'guess', guess: chosen.guess }, memory: chosen.memory };
  }
  if (view.canReady) {
    // La manche est finie : la mémoire porte sur un code désormais révélé.
    return { action: { type: 'ready' }, memory: null };
  }
  return { action: null, memory: memory ?? null };
}
