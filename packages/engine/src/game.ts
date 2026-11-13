/**
 * Machine à états d'une manche et d'un match.
 *
 * `applyAction` est immuable : elle ne touche jamais l'état reçu et renvoie un
 * état neuf accompagné des événements survenus (R61). Le serveur relaie ces
 * événements au client, qui s'en sert pour cadencer son affichage.
 *
 * Deux entrées seulement produisent un état : `applyAction`, pilotée par les
 * joueurs, et `forfeit`, pilotée par le serveur quand le délai de reconnexion
 * expire (R134, R138, D15). Le temps qui passe ne change jamais la phase tout
 * seul (R60).
 */

import { isCracked } from './mark.js';
import {
  attemptLimit,
  attemptsOf,
  codersFor,
  COLONNES_VALUES,
  COULEURS_VALUES,
  crackedIn,
  decodersFor,
  ESSAIS_VALUES,
  hasCracked,
  isDone,
  MANCHES_VALUES,
  markFor,
  MODE_VALUES,
  validateSequence,
} from './rules.js';
import {
  ALL_SEATS,
  elementAt,
  IllegalActionError,
  isSeat,
  opponentOf,
  SEATS,
  type Action,
  type Attempt,
  type GameEvent,
  type GameMode,
  type GameState,
  type GameStep,
  type Rng,
  type RoomOptions,
} from './types.js';

/** Valeurs par défaut du salon (R15). Le duel est le défaut (D2). */
export const DEFAULT_OPTIONS: RoomOptions = {
  mode: 'simultane',
  manches: 3,
  colonnes: 4,
  couleurs: 6,
  essais: 10,
  doublons: true,
};

/** Manches à gagner pour emporter le match : `⌈N/2⌉` (R91). */
export function winThreshold(manches: number): number {
  return Math.ceil(manches / 2);
}

/* ------------------------------------------------------------------ */
/* Assainissement des options                                          */
/* ------------------------------------------------------------------ */

/**
 * Lit un champ d'une entrée non fiable, sans jamais la transtyper.
 *
 * `Object.hasOwn` écarte au passage tout ce qui viendrait du prototype : un
 * message trafiqué ne peut pas faire passer `constructor` pour une option.
 */
function field(raw: unknown, key: string): unknown {
  if (typeof raw !== 'object' || raw === null || !Object.hasOwn(raw, key)) return undefined;
  return Reflect.get(raw, key);
}

function pickFrom(value: unknown, domain: readonly number[], fallback: number): number {
  return typeof value === 'number' && domain.includes(value) ? value : fallback;
}

function pickMode(value: unknown, fallback: GameMode): GameMode {
  return MODE_VALUES.find((mode) => mode === value) ?? fallback;
}

/**
 * Normalise n'importe quelle entrée non fiable en options valides (R16).
 *
 * Cette fonction ne lève jamais : le salon doit pouvoir accepter un formulaire
 * incomplet, un client d'une version antérieure ou un message trafiqué sans
 * refuser la partie. Toute valeur absente, du mauvais type ou hors domaine
 * retombe sur le défaut de R15.
 *
 * Elle fait aussi respecter la contrainte de cohérence R18 : sans doublon,
 * il faut au moins autant de couleurs que de colonnes, sinon aucun code
 * n'existe. On relève les couleurs plutôt que de raccourcir le code (R19, D6) :
 * l'hôte a choisi la longueur du code volontairement, la contrainte doit céder
 * sur le paramètre le moins visible.
 *
 * Idempotente par construction (R21) : la sortie appartient déjà aux domaines,
 * un second passage ne change rien.
 */
export function sanitizeOptions(raw: unknown): RoomOptions {
  const mode = pickMode(field(raw, 'mode'), DEFAULT_OPTIONS.mode);
  const manches = pickFrom(field(raw, 'manches'), MANCHES_VALUES, DEFAULT_OPTIONS.manches);
  const colonnes = pickFrom(field(raw, 'colonnes'), COLONNES_VALUES, DEFAULT_OPTIONS.colonnes);
  const essais = pickFrom(field(raw, 'essais'), ESSAIS_VALUES, DEFAULT_OPTIONS.essais);
  const rawDoublons = field(raw, 'doublons');
  const doublons = typeof rawDoublons === 'boolean' ? rawDoublons : DEFAULT_OPTIONS.doublons;
  let couleurs = pickFrom(field(raw, 'couleurs'), COULEURS_VALUES, DEFAULT_OPTIONS.couleurs);

  if (!doublons && couleurs < colonnes) {
    // Plus petite valeur du domaine supérieure ou égale à `colonnes`. Le
    // domaine des couleurs (max 8) couvre celui des colonnes (max 6) : la
    // correction aboutit toujours (R19).
    const raised = COULEURS_VALUES.find((value) => value >= colonnes);
    couleurs = raised ?? colonnes;
  }

  return { mode, manches, colonnes, couleurs, essais, doublons };
}

/* ------------------------------------------------------------------ */
/* Création et ouverture d'une manche                                  */
/* ------------------------------------------------------------------ */

export interface GameSetup {
  /** Options brutes : elles passent systématiquement par `sanitizeOptions` (R20). */
  options?: unknown;
}

/** Manche vierge : codes effacés, propositions effacées, score conservé. */
function openRound(
  options: RoomOptions,
  round: number,
  firstCoder: number,
  scores: readonly number[],
): GameState {
  return {
    options,
    phase: 'composing',
    round,
    leg: 0,
    firstCoder,
    codes: [null, null],
    revealed: [false, false],
    attempts: [[], []],
    ready: [false, false],
    scores: [...scores],
    roundWinner: null,
    winner: null,
  };
}

/**
 * Crée un match.
 *
 * Le codeur du temps 1 de la première manche est tiré au sort (R79, D12) :
 * chercher en second donne une information sur l'objectif à battre, on partage
 * cet avantage. Le tirage a lieu dans les deux modes pour que la consommation
 * du `rng` — donc la partie rejouée à graine égale — ne dépende pas du mode.
 *
 * Aucun événement n'est produit ici : `createGame` n'est pas un coup. Le
 * serveur diffuse `roundStartedEvent(state)` juste après (R125).
 */
export function createGame(setup: GameSetup, rng: Rng): GameState {
  const options = sanitizeOptions(setup.options);
  return openRound(options, 1, rng.nextInt(SEATS), [0, 0]);
}

/**
 * Événement d'ouverture du temps courant (R125).
 *
 * Il est émis à chaque entrée en `'composing'` : au début d'une manche, et de
 * nouveau au passage au temps 2 du mode alterné, où le codeur change (R83).
 * `codersSeat` dit toujours qui doit composer maintenant, ce qui évite au
 * client de rejouer la règle des rôles.
 */
export function roundStartedEvent(state: GameState): GameEvent {
  return { type: 'round-started', round: state.round, codersSeat: [...codersFor(state)] };
}

/* ------------------------------------------------------------------ */
/* Action                                                              */
/* ------------------------------------------------------------------ */

/**
 * Applique une action.
 *
 * `actor` est le siège prétendu de l'auteur. Le serveur le renseigne toujours à
 * partir de la connexion authentifiée, jamais du contenu du message client
 * (R109). Il est optionnel dans la signature imposée, mais le moteur refuse
 * toute action non attribuée : en simultané il n'existe pas de « joueur
 * courant » à qui l'imputer par défaut, et deviner serait une faille.
 *
 * `rng` fait partie du contrat et reste inutilisé aujourd'hui : le seul
 * arbitrage aléatoire du moteur a lieu à la création (R145). On le garde pour
 * que le serveur appelle toujours de la même façon, et pour qu'une variante
 * future n'ait pas à casser la signature.
 */
export function applyAction(
  state: GameState,
  action: Action,
  rng: Rng,
  actor?: number,
): GameStep {
  void rng;
  if (state.phase === 'match-over') {
    // État terminal : aucune transition n'en part, la revanche est un nouveau
    // match créé par le salon (R59, R119).
    throw new IllegalActionError('WRONG_PHASE', 'Le match est terminé');
  }
  if (!isSeat(actor)) {
    throw new IllegalActionError('BAD_SEAT', 'Action non attribuée à un siège');
  }
  switch (action.type) {
    case 'submit-code':
      return applySubmitCode(state, actor, action.code);
    case 'guess':
      return applyGuess(state, actor, action.guess);
    case 'ready':
      return applyReady(state, actor);
  }
}

/** Composition d'un code (R54, R65, R78). */
function applySubmitCode(state: GameState, seat: number, code: unknown): GameStep {
  if (state.phase !== 'composing') {
    throw new IllegalActionError('WRONG_PHASE', 'On ne compose pas dans cette phase');
  }
  const coders = codersFor(state);
  if (!coders.includes(seat)) {
    throw new IllegalActionError(
      'NOT_YOUR_TURN',
      `Le siège ${String(seat)} n'a pas de code à composer`,
    );
  }
  if (elementAt(state.codes, seat, 'code') !== null) {
    // Un code soumis est figé : sans cela, un codeur pourrait l'adapter aux
    // propositions reçues et rendre le code introuvable (R114, D7).
    throw new IllegalActionError('ALREADY_SUBMITTED', 'Le code est déjà soumis');
  }

  const clean = validateSequence(code, state.options, 'code');
  const codes = [...state.codes];
  codes[seat] = clean;
  const events: GameEvent[] = [{ type: 'code-submitted', seat }];

  // `code-submitted` ne porte que le siège : il est diffusé aux deux joueurs
  // (R124). Le contenu, lui, ne sort que par `viewFor`.
  const everyoneReady = coders.every((coder) => elementAt(codes, coder, 'code') !== null);
  return {
    state: { ...state, codes, phase: everyoneReady ? 'guessing' : 'composing' },
    events,
  };
}

/** Proposition, marquée immédiatement dans la même transition (R55). */
function applyGuess(state: GameState, seat: number, guess: unknown): GameStep {
  if (state.phase !== 'guessing') {
    throw new IllegalActionError('WRONG_PHASE', 'On ne propose pas dans cette phase');
  }
  if (!decodersFor(state).includes(seat)) {
    throw new IllegalActionError(
      'NOT_YOUR_TURN',
      `Le siège ${String(seat)} ne cherche pas de code en ce moment`,
    );
  }
  if (isDone(state, seat)) {
    throw new IllegalActionError('NO_ATTEMPTS_LEFT', 'Plus aucune proposition possible');
  }

  const clean = validateSequence(guess, state.options, 'proposition');
  const attempt: Attempt = markFor(state, seat, clean);
  const index = attemptsOf(state, seat).length;

  const attempts = state.attempts.map((row, row_seat) =>
    row_seat === seat ? [...row, attempt] : row,
  );
  const played: GameState = { ...state, attempts };

  const events: GameEvent[] = [
    { type: 'guess-made', seat, guess: [...clean], mark: attempt.mark, index },
  ];
  if (isCracked(attempt.mark, state.options.colonnes)) {
    // `attempts` compte les essais consommés, donc `index + 1` (R12, R128).
    events.push({ type: 'code-cracked', seat, attempts: index + 1 });
  } else if (index + 1 >= attemptLimit(played, seat)) {
    events.push({ type: 'attempts-exhausted', seat });
  }

  return state.options.mode === 'simultane'
    ? resolveSimultaneous(played, seat, events)
    : resolveAlternating(played, events);
}

/**
 * Duel : le premier qui trouve gagne la manche (R71).
 *
 * La manche bascule immédiatement, même si l'adversaire n'a pas épuisé ses
 * essais — sa proposition suivante sera refusée (R72, R117). L'arbitrage du cas
 * « les deux trouvent à la même proposition numéro n » (R75) se règle donc tout
 * seul : c'est l'ordre dans lequel le serveur applique les actions qui tranche
 * (R146), et son compteur monotone interdit l'égalité parfaite (R76). Le moteur
 * n'a besoin d'aucune horloge.
 */
function resolveSimultaneous(state: GameState, seat: number, events: GameEvent[]): GameStep {
  if (hasCracked(state, seat)) {
    return endRound(state, seat, events);
  }
  // Un décodeur épuisé n'arrête pas la manche : l'autre joue seul jusqu'à
  // trouver ou épuiser (R73). Les deux épuisés, la manche est nulle (R74).
  if (ALL_SEATS.every((other) => isDone(state, other))) {
    return endRound(state, null, events);
  }
  return { state, events };
}

/**
 * Chacun son tour : la manche se joue en deux temps (R77).
 *
 * Le temps courant se termine quand son décodeur a trouvé ou épuisé. À la fin
 * du temps 1, le code cherché est révélé aux deux joueurs (R82, D13) — il ne
 * renseigne en rien sur le code du temps 2 — et la manche revient en
 * `'composing'` (R83). À la fin du temps 2, on compare.
 */
function resolveAlternating(state: GameState, events: GameEvent[]): GameStep {
  const decoder = elementAt(decodersFor(state), 0, 'décodeur');
  if (!isDone(state, decoder)) return { state, events };

  if (state.leg === 0) {
    const revealed = [...state.revealed];
    revealed[state.firstCoder] = true;
    const second: GameState = { ...state, revealed, leg: 1, phase: 'composing' };
    events.push(roundStartedEvent(second));
    return { state: second, events };
  }

  return endRound(state, alternatingWinner(state), events);
}

/**
 * Vainqueur d'une manche alternée.
 *
 * Celui qui a trouvé en moins d'essais (R86) ; trouver bat ne pas trouver
 * (R87) ; à égalité stricte, ou si aucun n'a trouvé, la manche est nulle
 * (R88, R89) — la proximité n'est pas un critère.
 */
function alternatingWinner(state: GameState): number | null {
  const first = opponentOf(state.firstCoder);
  const second = state.firstCoder;
  const firstScore = crackedIn(state, first);
  const secondScore = crackedIn(state, second);
  if (firstScore === null && secondScore === null) return null;
  if (secondScore === null) return first;
  if (firstScore === null) return second;
  if (firstScore < secondScore) return first;
  if (secondScore < firstScore) return second;
  return null;
}

/**
 * Clôt la manche : score, révélation, puis éventuellement fin de match.
 *
 * L'ordre compte. Le score est incrémenté **avant** l'émission de `round-over`
 * (R64, R129), et `match-over` suit immédiatement dans le même lot d'événements
 * (R131) : le client reçoit d'un bloc le résultat de la manche et celui du
 * match, sans état intermédiaire à afficher.
 */
function endRound(state: GameState, roundWinner: number | null, events: GameEvent[]): GameStep {
  const scores = [...state.scores];
  if (roundWinner !== null) {
    scores[roundWinner] = elementAt(scores, roundWinner, 'score') + 1;
  }
  const ended: GameState = {
    ...state,
    // Les codes sont révélés à tous quand la manche se termine, quel qu'en soit
    // le motif (R101). Rien ne reste secret une fois la manche jouée.
    revealed: ALL_SEATS.map(() => true),
    scores,
    roundWinner,
    ready: [false, false],
    phase: 'round-over',
  };
  events.push({
    type: 'round-over',
    round: state.round,
    winner: roundWinner,
    codes: revealedCodes(ended),
  });

  const champion = scores.findIndex((score) => score >= winThreshold(state.options.manches));
  if (champion >= 0) {
    // Le match s'arrête à l'atteinte du seuil : les manches restantes ne se
    // jouent pas (R92).
    events.push({ type: 'match-over', winner: champion, scores: [...scores] });
    return { state: { ...ended, phase: 'match-over', winner: champion }, events };
  }
  return { state: ended, events };
}

/** Codes de la manche, indexés par siège composeur (R102, R130). */
function revealedCodes(state: GameState): number[][] {
  // Un code jamais composé sort en tableau vide plutôt qu'en `null` : le type
  // imposé de l'événement est `number[][]` (R123), et le cas ne se produit
  // qu'à l'annulation d'une manche par forfait (R138, R142).
  return state.codes.map((code) => (code === null ? [] : [...code]));
}

/**
 * Enchaînement sur la manche suivante (R97, D16).
 *
 * `ready` est le seul déclencheur : on préfère un enchaînement explicite à un
 * compte à rebours automatique, parce que le code révélé doit pouvoir être lu
 * et discuté. Il n'a pas d'événement propre — aucun de la liste imposée ne lui
 * correspond (R123) — et il est idempotent : un second `ready` du même siège ne
 * produit rien et ne lève pas (R118).
 */
function applyReady(state: GameState, seat: number): GameStep {
  if (state.phase !== 'round-over') {
    throw new IllegalActionError('WRONG_PHASE', 'Aucune manche à enchaîner');
  }
  if (elementAt(state.ready, seat, 'siège')) {
    return { state, events: [] };
  }
  const ready = [...state.ready];
  ready[seat] = true;
  if (!ready.every((value) => value)) {
    return { state: { ...state, ready }, events: [] };
  }

  // Une manche nulle ne compte pour personne et ne consomme pas de manche : on
  // rejoue la même (R94, D9). Sans cela, un « meilleur des 3 » pourrait
  // s'achever sans vainqueur.
  const round = state.roundWinner === null ? state.round : state.round + 1;
  // Le codeur initial alterne à chaque manche, nulle rejouée comprise (R79,
  // R80), pour partager l'avantage du second décodeur.
  const next = openRound(state.options, round, opponentOf(state.firstCoder), state.scores);
  return { state: next, events: [roundStartedEvent(next)] };
}

/* ------------------------------------------------------------------ */
/* Manche réclamée                                                     */
/* ------------------------------------------------------------------ */

/**
 * Ce siège peut-il réclamer la manche, si l'adversaire tarde ?
 *
 * Seulement quand **il n'a plus rien à faire** et que tout dépend de l'autre :
 * en simultané, il est à court d'essais et l'adversaire cherche encore (R73) ;
 * en alterné, il est codeur et le décodeur du temps courant cherche (R81). Le
 * moteur ne mesure aucun temps (R60) : le délai d'inactivité appartient au
 * serveur, qui seul décide qu'il est écoulé.
 */
export function claimableBy(state: GameState, seat: number): boolean {
  if (state.phase !== 'guessing' || !isSeat(seat)) return false;
  const decoders = decodersFor(state);
  const other = opponentOf(seat);
  const idle = !decoders.includes(seat) || isDone(state, seat);
  return idle && decoders.includes(other) && !isDone(state, other);
}

/**
 * La manche réclamée (R73 bis, R81 bis).
 *
 * L'adversaire est resté connecté sans proposer pendant le délai que le
 * serveur lui a laissé : la manche revient au siège qui l'a réclamée, et
 * compte comme une manche gagnée — c'est ce qui la distingue d'un forfait, qui
 * ne fabrique aucune manche (R138). Les codes sont révélés et le match peut se
 * terminer, exactement comme pour une manche jouée jusqu'au bout.
 *
 * Comme `forfeit`, c'est une entrée du serveur et non une action de joueur :
 * elle ne passe pas par `applyAction`, et un client ne peut pas la demander
 * pour l'autre.
 */
export function claimRound(state: GameState, claimant: number): GameStep {
  if (!isSeat(claimant)) {
    throw new IllegalActionError('BAD_SEAT', `Siège inconnu : ${String(claimant)}`);
  }
  if (!claimableBy(state, claimant)) {
    throw new IllegalActionError('WRONG_PHASE', 'Aucune manche à réclamer ici');
  }
  const step = endRound(state, claimant, []);
  return {
    state: step.state,
    events: step.events.map((event) =>
      event.type === 'round-over' ? { ...event, claimedBy: claimant } : event,
    ),
  };
}

/* ------------------------------------------------------------------ */
/* Forfait                                                             */
/* ------------------------------------------------------------------ */

/**
 * Forfait : délai de reconnexion dépassé, ou abandon explicite (R138, R140).
 *
 * Le moteur ne mesure rien et ne connaît pas le réseau (R134) : il expose
 * seulement l'effet d'une décision prise par le serveur, seul détenteur de
 * l'état autoritatif (D15).
 *
 * La manche en cours est **annulée** : elle n'entre pas dans le score. Le match
 * est perdu par le siège absent, mais le score reste tel quel — un forfait ne
 * fabrique pas de manches gagnées (D10), le tableau final ne doit pas mentir
 * sur ce qui a été joué. Les codes sont révélés à la clôture (R142).
 */
export function forfeit(state: GameState, absent: readonly number[]): GameStep {
  if (state.phase === 'match-over') {
    throw new IllegalActionError('WRONG_PHASE', 'Le match est déjà terminé');
  }
  for (const seat of absent) {
    if (!isSeat(seat)) {
      throw new IllegalActionError('BAD_SEAT', `Siège inconnu : ${String(seat)}`);
    }
  }
  const present = ALL_SEATS.filter((seat) => !absent.includes(seat));
  // Les deux absents : le match s'arrête sans vainqueur et n'est classé pour
  // personne (R96, R141).
  const winner = present.length === 1 ? elementAt(present, 0, 'siège') : null;

  const revealed: GameState = { ...state, revealed: ALL_SEATS.map(() => true) };
  const events: GameEvent[] = [];
  if (state.phase !== 'round-over') {
    events.push({
      type: 'round-over',
      round: state.round,
      winner: null,
      codes: revealedCodes(revealed),
    });
  }
  events.push({ type: 'match-over', winner, scores: [...state.scores] });
  return {
    state: { ...revealed, phase: 'match-over', roundWinner: null, winner },
    events,
  };
}
