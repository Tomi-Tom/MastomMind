import { describe, expect, it } from 'vitest';

import {
  colourFromKey,
  emptyDraft,
  eraseLast,
  isDraftFull,
  isSpent,
  lastFilled,
  markCounts,
  markSentence,
  matchReason,
  nextSlot,
  otherTrackHasActivity,
  outcomeOf,
  pegsOf,
  placeColour,
  roundReason,
  seatAccent,
  setSlot,
  taskOf,
  toCode,
} from './duel.js';

const REPEATABLE = { doublons: true };
const DISTINCT = { doublons: false };

describe('pastilles d’indice (R32, R33, R34)', () => {
  it('groupe et trie : bien placés, puis mal placés, puis les muets', () => {
    expect(pegsOf({ exact: 2, colour: 1 }, 4)).toEqual(['exact', 'exact', 'colour', 'none']);
  });

  it('rend toujours autant de pastilles que de colonnes, jamais une par indice', () => {
    expect(pegsOf({ exact: 0, colour: 0 }, 6)).toHaveLength(6);
    expect(pegsOf({ exact: 6, colour: 0 }, 6)).toHaveLength(6);
  });

  it('ne dépasse jamais la ligne, même sur un marquage aberrant', () => {
    expect(pegsOf({ exact: 9, colour: 9 }, 3)).toEqual(['exact', 'exact', 'exact']);
    expect(pegsOf({ exact: 2, colour: 9 }, 3)).toEqual(['exact', 'exact', 'colour']);
  });

  it('ignore un marquage négatif plutôt que de trouer la ligne', () => {
    expect(pegsOf({ exact: -2, colour: 1 }, 3)).toEqual(['colour', 'none', 'none']);
  });

  it('énonce le marquage sans jamais nommer de colonne (H3)', () => {
    const sentence = markSentence({ exact: 2, colour: 1 }, 4);
    expect(sentence).toContain('2 bien placés');
    expect(sentence).toContain('1 mal placé');
    expect(sentence).not.toMatch(/colonne/i);
    expect(markSentence({ exact: 0, colour: 0 }, 4)).toContain('Aucune');
  });
});

describe('markCounts (R32, R33, R34)', () => {
  it('compte séparément bien placés et mal placés', () => {
    expect(markCounts({ exact: 2, colour: 1 }, 4)).toEqual({ exact: 2, colour: 1, none: 1 });
  });
  it('ne dépasse jamais le nombre de colonnes, même sur une marque aberrante', () => {
    expect(markCounts({ exact: 9, colour: 9 }, 4)).toEqual({ exact: 4, colour: 0, none: 0 });
  });
});

describe('saisie d’une suite', () => {
  it('part d’une suite trouée de la bonne longueur', () => {
    expect(emptyDraft(4)).toEqual([null, null, null, null]);
    expect(nextSlot(emptyDraft(4))).toBe(0);
    expect(lastFilled(emptyDraft(4))).toBe(-1);
  });

  it('pose dans le premier logement libre', () => {
    const draft = placeColour(placeColour(emptyDraft(3), 2, REPEATABLE), 0, REPEATABLE);
    expect(draft).toEqual([2, 0, null]);
    expect(nextSlot(draft)).toBe(2);
  });

  it('accepte le doublon quand l’option l’autorise (R23)', () => {
    const draft = placeColour(placeColour(emptyDraft(2), 1, REPEATABLE), 1, REPEATABLE);
    expect(draft).toEqual([1, 1]);
  });

  it('refuse le doublon quand l’option l’interdit, sans rien déplacer (R24)', () => {
    const first = placeColour(emptyDraft(3), 1, DISTINCT);
    expect(placeColour(first, 1, DISTINCT)).toEqual([1, null, null]);
    expect(isSpent(first, 1, DISTINCT)).toBe(true);
    expect(isSpent(first, 1, REPEATABLE)).toBe(false);
  });

  it('ne pose plus rien quand la suite est pleine', () => {
    const full = [0, 1];
    expect(placeColour(full, 2, REPEATABLE)).toBe(full);
  });

  it('efface le dernier logement rempli', () => {
    expect(eraseLast([0, 1, null])).toEqual([0, null, null]);
    expect(eraseLast([null, null])).toEqual([null, null]);
  });

  it('écrit un logement précis, et l’efface avec null', () => {
    expect(setSlot([0, 1], 1, 3)).toEqual([0, 3]);
    expect(setSlot([0, 1], 0, null)).toEqual([null, 1]);
    expect(setSlot([0, 1], 5, 3)).toEqual([0, 1]);
  });

  it('ne rend un code que si la suite est pleine (R8, R110)', () => {
    expect(isDraftFull([0, 1])).toBe(true);
    expect(isDraftFull([0, null])).toBe(false);
    expect(toCode([0, null])).toBeNull();
    expect(toCode([0, 1])).toEqual([0, 1]);
    expect(toCode([])).toBeNull();
  });
});

describe('clavier', () => {
  it('associe les chiffres 1..8 aux index 0..7', () => {
    expect(colourFromKey('1', 6)).toBe(0);
    expect(colourFromKey('6', 6)).toBe(5);
  });

  it('ne pose rien au-delà de la réserve de la partie (R4)', () => {
    expect(colourFromKey('7', 6)).toBeNull();
    expect(colourFromKey('9', 8)).toBeNull();
  });

  it('ignore ce qui n’est pas un chiffre de couleur', () => {
    expect(colourFromKey('0', 6)).toBeNull();
    expect(colourFromKey('a', 6)).toBeNull();
    expect(colourFromKey('Enter', 6)).toBeNull();
  });
});

describe('ce que la partie attend du joueur', () => {
  const base = { phase: 'guessing' as const, canSubmitCode: false, canGuess: false, canReady: false };

  it('lit les autorisations de la vue, jamais la seule phase', () => {
    expect(taskOf({ ...base, phase: 'composing', canSubmitCode: true })).toBe('compose');
    expect(taskOf({ ...base, canGuess: true })).toBe('guess');
    expect(taskOf({ ...base, phase: 'round-over', canReady: true })).toBe('ready');
  });

  it('attend quand le siège a déjà joué son tour (R66)', () => {
    expect(taskOf({ ...base, phase: 'composing' })).toBe('wait');
  });

  it('un match fini n’attend plus rien', () => {
    expect(taskOf({ ...base, phase: 'match-over', canReady: true })).toBe('over');
  });

  it('distingue trouvé, épuisé et en course', () => {
    const game = { crackedIn: [3, null], exhausted: [false, true] };
    expect(outcomeOf(game, 0)).toBe('cracked');
    expect(outcomeOf(game, 1)).toBe('exhausted');
    expect(outcomeOf({ crackedIn: [null, null], exhausted: [false, false] }, 0)).toBeNull();
  });
});

describe('accent de siège', () => {
  it('garde la convention du salon : siège 1 cyan, siège 2 magenta', () => {
    expect(seatAccent(0)).toBe('var(--neon)');
    expect(seatAccent(1)).toBe('var(--signal)');
  });
});

describe('explication du résultat d’une manche', () => {
  const simultane = { options: { mode: 'simultane' as const } };
  const alterne = { options: { mode: 'alterne' as const } };

  it('dit « le premier » en simultané (R71)', () => {
    const reason = roundReason(
      { ...simultane, crackedIn: [4, null], roundWinner: 0 },
      'Ada',
    );
    expect(reason).toContain('le premier');
    expect(reason).toContain('4 essais');
  });

  it('dit « le moins d’essais » en alterné (R86)', () => {
    const reason = roundReason({ ...alterne, crackedIn: [4, 6], roundWinner: 0 }, 'Ada');
    expect(reason).toContain('moins');
  });

  it('dit qu’une manche a été réclamée, même si le gagnant avait cassé un code avant (R81 bis)', () => {
    const reason = roundReason({ ...alterne, crackedIn: [4, null], roundWinner: 0 }, 'Ada', 0);
    expect(reason).toContain('réclamé');
    expect(reason).not.toContain('moins');
  });

  it('explique qu’une manche nulle ne coûte rien (R94, D9)', () => {
    const nobody = roundReason(
      { ...simultane, crackedIn: [null, null], roundWinner: null },
      '',
    );
    expect(nobody).toContain('Personne');
    expect(nobody).toContain('le score ne bouge pas');

    const tie = roundReason({ ...alterne, crackedIn: [5, 5], roundWinner: null }, '');
    expect(tie).toContain('Même nombre d’essais');
  });
});

describe('explication du résultat d’un match', () => {
  it('annonce le seuil atteint (R91)', () => {
    const reason = matchReason({ winner: 1, scores: [1, 2], target: 2 }, 'Ada');
    expect(reason).toContain('Ada');
    expect(reason).toContain('2 manches');
  });

  it('n’invente pas de manches gagnées après un abandon (R138, D10)', () => {
    const reason = matchReason({ winner: 1, scores: [0, 1], target: 2 }, 'Ada');
    expect(reason).toContain('abandon');
    expect(reason).not.toContain('nulle');
  });

  it('sait dire un match sans vainqueur', () => {
    expect(matchReason({ winner: null, scores: [1, 1], target: 2 }, '')).toContain('Match nul');
  });
});

describe('otherTrackHasActivity — le point sur l’onglet qu’on ne regarde pas', () => {
  it('s’allume quand c’est l’adversaire qui vient de jouer', () => {
    expect(otherTrackHasActivity({ lastEventSeat: 1 }, 0)).toBe(true);
  });

  it('reste éteint quand c’est nous', () => {
    expect(otherTrackHasActivity({ lastEventSeat: 0 }, 0)).toBe(false);
  });

  it('reste éteint quand rien ne vient de se jouer', () => {
    expect(otherTrackHasActivity({ lastEventSeat: null }, 0)).toBe(false);
  });
});
