/**
 * Ce que l'écran de duel calcule, sans React et sans réseau.
 *
 * Tout ce qui se teste sans navigateur vit ici : la mise en forme des indices,
 * la saisie d'un code, la lecture de ce que la vue attend du joueur. Les
 * composants n'ont alors plus qu'à dessiner.
 *
 * Deux fonctions portent une règle et pas une décoration :
 *  - `pegsOf` **trie** les indices — bien placés d'abord, mal placés ensuite,
 *    logements muets à la fin (R32, R34, D22) — et rend une liste de longueur
 *    `colonnes` qu'on n'aligne jamais sur la proposition (R33, H3) ;
 *  - `placeColour` refuse le doublon quand l'option l'interdit (R23, R24), au
 *    lieu de laisser le serveur rejeter la proposition après coup.
 *
 * Les paramètres sont typés au plus juste (`Pick<GameView, …>`) : une fonction
 * qui n'a besoin que de trois champs se teste avec trois champs.
 */

import type { GameView, Mark, RoomOptions } from '@mastommind/engine';

/* ------------------------------------------------------------------ */
/* Les indices                                                         */
/* ------------------------------------------------------------------ */

/**
 * Nature d'une pastille d'indice.
 *
 * `'none'` n'est pas un indice : c'est un logement resté muet, dessiné en
 * dernier et en neutre (R34). Il dit « il reste de la place », pas « il manque
 * quelque chose à cet endroit ».
 */
export type PegKind = 'exact' | 'colour' | 'none';

/**
 * Les pastilles d'un marquage, groupées et triées.
 *
 * On borne `exact` puis `colour` : un marquage aberrant — qui ne devrait jamais
 * sortir du moteur — donnerait sinon une ligne plus longue que le code, et
 * l'écran mentirait au lieu de se plaindre.
 */
export function pegsOf(mark: Mark, colonnes: number): PegKind[] {
  const columns = Math.max(0, colonnes);
  const exact = Math.max(0, Math.min(columns, mark.exact));
  const colour = Math.max(0, Math.min(columns - exact, mark.colour));
  const mute = columns - exact - colour;
  return [
    ...Array.from({ length: exact }, (): PegKind => 'exact'),
    ...Array.from({ length: colour }, (): PegKind => 'colour'),
    ...Array.from({ length: mute }, (): PegKind => 'none'),
  ];
}

export interface MarkCounts {
  exact: number;
  colour: number;
  none: number;
}

/** Les trois comptes d'un marquage, bornés comme `pegsOf` (R32-R34). */
export function markCounts(mark: Mark, colonnes: number): MarkCounts {
  const columns = Math.max(0, colonnes);
  const exact = Math.max(0, Math.min(columns, mark.exact));
  const colour = Math.max(0, Math.min(columns - exact, mark.colour));
  return { exact, colour, none: columns - exact - colour };
}

/** Accord en nombre, pour ne pas écrire « 1 pions ». */
function plural(count: number, word: string): string {
  return `${String(count)} ${word}${count > 1 ? 's' : ''}`;
}

/**
 * Le marquage en toutes lettres, pour le lecteur d'écran et l'infobulle.
 *
 * C'est la seule lecture disponible sans voir les pastilles ; elle doit donc
 * dire la même chose qu'elles, et surtout ne jamais nommer de colonne.
 */
export function markSentence(mark: Mark, colonnes: number): string {
  const pegs = pegsOf(mark, colonnes);
  const exact = pegs.filter((peg) => peg === 'exact').length;
  const colour = pegs.filter((peg) => peg === 'colour').length;
  if (exact === 0 && colour === 0) return 'Aucune couleur du code, rien à retenir';
  const parts: string[] = [];
  if (exact > 0) parts.push(plural(exact, 'bien placé'));
  if (colour > 0) parts.push(plural(colour, 'mal placé'));
  return `${parts.join(', ')} — sans savoir où`;
}

/* ------------------------------------------------------------------ */
/* La saisie d'un code ou d'une proposition                            */
/* ------------------------------------------------------------------ */

/**
 * Une suite en cours de saisie : `null` pour un logement encore vide.
 *
 * On garde des trous pendant la saisie, alors qu'un code n'en a jamais (R8) :
 * c'est justement ce qui distingue un brouillon d'un code, et `toCode` refuse
 * de rendre le second tant que le premier n'est pas plein.
 */
export type Draft = readonly (number | null)[];

export function emptyDraft(colonnes: number): Draft {
  return Array.from({ length: Math.max(0, colonnes) }, (): number | null => null);
}

/** Premier logement vide, ou `-1` si la suite est pleine. */
export function nextSlot(draft: Draft): number {
  return draft.findIndex((slot) => slot === null);
}

/** Dernier logement rempli, ou `-1` si la suite est vide. */
export function lastFilled(draft: Draft): number {
  for (let index = draft.length - 1; index >= 0; index -= 1) {
    if (draft[index] !== null) return index;
  }
  return -1;
}

export function isDraftFull(draft: Draft): boolean {
  return draft.length > 0 && draft.every((slot) => slot !== null);
}

/**
 * Le code correspondant, ou `null` s'il en manque un morceau.
 *
 * Ce filtre est le seul chemin vers l'envoi : impossible de soumettre une suite
 * trouée par mégarde, ce que le moteur refuserait de toute façon (R110).
 */
export function toCode(draft: Draft): number[] | null {
  const code: number[] = [];
  for (const slot of draft) {
    if (slot === null) return null;
    code.push(slot);
  }
  return code.length > 0 ? code : null;
}

/**
 * Couleur déjà posée alors que les doublons sont interdits (R23, R24).
 *
 * On grise la couleur dans la palette plutôt que d'accepter la pose et de la
 * faire rejeter par le serveur : la contrainte doit se voir avant le clic.
 */
export function isSpent(draft: Draft, colour: number, options: Pick<RoomOptions, 'doublons'>): boolean {
  if (options.doublons) return false;
  return draft.includes(colour);
}

/**
 * Pose une couleur dans le premier logement libre.
 *
 * Rend la suite inchangée si elle est pleine ou si le doublon est interdit :
 * une pose impossible ne doit jamais déplacer discrètement autre chose.
 */
export function placeColour(
  draft: Draft,
  colour: number,
  options: Pick<RoomOptions, 'doublons'>,
): Draft {
  if (isSpent(draft, colour, options)) return draft;
  const slot = nextSlot(draft);
  if (slot < 0) return draft;
  return setSlot(draft, slot, colour);
}

/** Écrit — ou efface, avec `null` — un logement précis. */
export function setSlot(draft: Draft, index: number, colour: number | null): Draft {
  if (index < 0 || index >= draft.length) return draft;
  return draft.map((slot, position) => (position === index ? colour : slot));
}

/** Efface le dernier logement rempli. C'est ce que fait Retour arrière. */
export function eraseLast(draft: Draft): Draft {
  const index = lastFilled(draft);
  return index < 0 ? draft : setSlot(draft, index, null);
}

/**
 * Couleur posée par une touche du clavier, `null` si la touche n'en pose aucune.
 *
 * Les chiffres `1..8` correspondent aux index `0..7` (voir `COLOURS`), et l'on
 * refuse au-delà de la réserve de la partie : `5` ne doit rien poser sur une
 * table à quatre couleurs.
 */
export function colourFromKey(key: string, couleurs: number): number | null {
  if (key.length !== 1) return null;
  const digit = Number.parseInt(key, 10);
  if (!Number.isInteger(digit) || digit < 1) return null;
  const colour = digit - 1;
  return colour < couleurs ? colour : null;
}

/* ------------------------------------------------------------------ */
/* Ce que la partie attend du joueur                                   */
/* ------------------------------------------------------------------ */

/**
 * Ce que l'écran doit mettre en scène pour le joueur local.
 *
 * On le déduit des trois `can*` de la vue plutôt que de la phase : c'est le
 * serveur qui sait si ce siège a encore quelque chose à jouer — en simultané,
 * un joueur peut avoir fini de composer quand l'autre compose encore (R66).
 */
export type Task = 'compose' | 'guess' | 'ready' | 'wait' | 'over';

export function taskOf(
  game: Pick<GameView, 'phase' | 'canSubmitCode' | 'canGuess' | 'canReady'>,
): Task {
  if (game.phase === 'match-over') return 'over';
  if (game.canSubmitCode) return 'compose';
  if (game.canGuess) return 'guess';
  if (game.canReady) return 'ready';
  return 'wait';
}

/** Sort d'un décodeur dans la manche courante : trouvé, épuisé, ou en course. */
export type Outcome = 'cracked' | 'exhausted' | null;

export function outcomeOf(
  game: Pick<GameView, 'crackedIn' | 'exhausted'>,
  seat: number,
): Outcome {
  if ((game.crackedIn[seat] ?? null) !== null) return 'cracked';
  return (game.exhausted[seat] ?? false) ? 'exhausted' : null;
}

/**
 * Accent d'un siège : cyan pour le siège 1, magenta pour le siège 2.
 *
 * La convention vient du salon et ne bouge plus de la partie : c'est elle qui
 * permet de savoir de qui parle une bannière sans lire le nom.
 */
export function seatAccent(seat: number): string {
  return seat === 0 ? 'var(--neon)' : 'var(--signal)';
}

export function seatWash(seat: number): string {
  return seat === 0 ? 'var(--neon-soft)' : 'var(--signal-soft)';
}

/**
 * Le point qui s'allume sur l'onglet qu'on ne regarde pas.
 *
 * Au téléphone, les deux pistes ne tiennent pas côte à côte et l'une est
 * forcément cachée. Sans ce signal, la moitié de la tension du mode simultané
 * disparaîtrait avec elle : on ne saurait plus que l'adversaire avance.
 *
 * `null` veut dire « rien ne vient de se jouer » : aucun point.
 */
export function otherTrackHasActivity(
  beat: { lastEventSeat: number | null },
  mySeat: number,
): boolean {
  return beat.lastEventSeat !== null && beat.lastEventSeat !== mySeat;
}

/**
 * Le résultat d'une manche, dit en une phrase.
 *
 * Les deux modes ne se gagnent pas de la même façon — le premier qui trouve en
 * simultané (R71), le moins d'essais en alterné (R86) — et un joueur qui ne
 * comprend pas pourquoi il vient de perdre a le sentiment d'un bug.
 */
export function roundReason(
  game: {
    /** Seul le mode compte ici : c'est lui qui dit comment on gagne. */
    options: Pick<RoomOptions, 'mode'>;
    crackedIn: readonly (number | null)[];
    roundWinner: number | null;
  },
  winnerName: string,
  /** Siège qui a réclamé la manche (`round-over.claimedBy`), s'il y en a un. */
  claimedBy: number | null = null,
): string {
  const winner = game.roundWinner;
  if (winner !== null && claimedBy === winner) {
    return `${winnerName} a réclamé la manche : son adversaire ne proposait plus.`;
  }
  if (winner === null) {
    const nobody = game.crackedIn.every((attempts) => attempts === null);
    return nobody
      ? 'Personne n’a trouvé : la manche est nulle, on la rejoue et le score ne bouge pas.'
      : 'Même nombre d’essais : la manche est nulle, on la rejoue et le score ne bouge pas.';
  }
  const attempts = game.crackedIn[winner] ?? null;
  if (attempts === null) return `${winnerName} remporte la manche.`;
  if (game.options.mode === 'simultane') {
    return `${winnerName} a cassé le code le premier, en ${plural(attempts, 'essai')}.`;
  }
  return `${winnerName} a trouvé en ${plural(attempts, 'essai')} — le moins des deux.`;
}

/**
 * Le résultat du match, dit en une phrase.
 *
 * Un match ne se termine pas toujours parce qu'on a gagné assez de manches : il
 * peut s'arrêter sur un abandon ou un forfait, et le score reste alors celui
 * qui a été joué (R138, D10). Réutiliser la phrase de la manche produirait un
 * contresens — « personne n'a trouvé, la manche est nulle » sous un titre
 * annonçant un vainqueur.
 */
export function matchReason(
  game: Pick<GameView, 'winner' | 'scores' | 'target'>,
  winnerName: string,
): string {
  if (game.winner === null) {
    return 'Match nul : aucun des deux n’a atteint le nombre de manches nécessaire.';
  }
  const won = game.scores[game.winner] ?? 0;
  if (won >= game.target) {
    return `${winnerName} atteint ${plural(game.target, 'manche')} gagnée${game.target > 1 ? 's' : ''}.`;
  }
  // Le seuil n'est pas atteint : la partie s'est arrêtée autrement, et le
  // tableau ne doit pas prétendre le contraire.
  return `Match terminé par abandon. Le score reste celui qui a été joué.`;
}
