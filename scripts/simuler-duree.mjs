#!/usr/bin/env node
// MastomMind/scripts/simuler-duree.mjs
/**
 * Mesure la durée d'un match par simulation moteur-pur : deux robots
 * honnêtes (`chooseAction`, le même que le serveur pose en face d'un joueur
 * seul) jouent l'un contre l'autre, à graine fixe pour être rejouable.
 *
 * La durée n'est pas mesurée en temps machine — une simulation joue un match
 * en quelques millisecondes — mais **estimée** : on compte les événements du
 * moteur, par type, et on leur applique le même temps de lecture que le
 * client (`HOLD`, `anim/tokens.ts`), plus un temps de réflexion humain par
 * proposition et un temps d'installation du salon. C'est une estimation, pas
 * une mesure : la tâche 32 (l'automate Playwright) la confirme en conditions
 * réelles.
 *
 *   npm run build -w @mastommind/engine && node scripts/simuler-duree.mjs
 */
import {
  applyAction,
  chooseAction,
  createGame,
  createSeededRng,
  DEFAULT_OPTIONS,
  viewFor,
} from '../packages/engine/dist/index.js';

/** Temps de lecture de chaque évènement, en ms — copié de `anim/tokens.ts` (HOLD). */
export const HOLD_MS = {
  'code-submitted': 520,
  'round-started': 900,
  'guess-made': 620,
  'code-cracked': 1100,
  'attempts-exhausted': 900,
  'round-over': 1400,
  'match-over': 1600,
};

/** Temps de réflexion humain assumé par proposition, en ms — pas une mesure. */
export const REFLEXION_MS_PAR_ESSAI = 9_000;
/** Temps de composition d'un code au début de chaque manche, en ms. */
export const COMPOSITION_MS_PAR_CODE = 8_000;
/** Temps d'installation du salon avant le lancement, en ms. */
export const SALON_MS = 25_000;

/** Garde-fou : un match par défaut tient en quelques dizaines d'actions. */
const ACTIONS_MAX = 20_000;

/**
 * Joue un match complet, deux robots l'un contre l'autre, et rend son issue :
 * le vainqueur, le nombre de manches, et le compte des événements par type.
 */
export function jouerMatch(options, seed) {
  const rng = createSeededRng(seed);
  let state = createGame({ options }, rng);
  const memories = [null, null];
  const evenements = Object.fromEntries(Object.keys(HOLD_MS).map((type) => [type, 0]));
  // `createGame` n'émet rien : le serveur diffuse l'ouverture juste après (R125).
  evenements['round-started'] += 1;
  let actions = 0;

  while (state.phase !== 'match-over') {
    actions += 1;
    if (actions > ACTIONS_MAX) throw new Error('match sans fin — vérifier la graine');
    // On alterne le siège qui joue en premier : aucun des deux n'a l'avantage
    // systématique de proposer avant l'autre.
    const order = actions % 2 === 0 ? [0, 1] : [1, 0];
    let played = false;
    for (const seat of order) {
      if (state.phase === 'match-over') break;
      const view = viewFor(state, seat);
      const chosen = chooseAction(view, rng, memories[seat] ?? undefined);
      if (chosen.action === null) continue;
      memories[seat] = chosen.memory;
      const step = applyAction(state, chosen.action, rng, seat);
      state = step.state;
      for (const event of step.events) {
        evenements[event.type] = (evenements[event.type] ?? 0) + 1;
      }
      played = true;
    }
    if (!played) throw new Error('aucun siège n’a joué — blocage du moteur');
  }

  return {
    winner: state.winner,
    manches: state.round,
    events: Object.values(evenements).reduce((a, b) => a + b, 0),
    guesses: evenements['guess-made'],
    codes: evenements['code-submitted'],
    evenements,
  };
}

/**
 * Convertit l'issue d'un match en durée estimée : le salon, puis pour chaque
 * événement son temps de lecture, plus la réflexion humaine avant chaque
 * proposition et la composition de chaque code.
 */
export function dureeEstimeeMs(issue) {
  let lecture = 0;
  for (const [type, hold] of Object.entries(HOLD_MS)) {
    lecture += (issue.evenements[type] ?? 0) * hold;
  }
  return (
    SALON_MS +
    lecture +
    issue.guesses * REFLEXION_MS_PAR_ESSAI +
    issue.codes * COMPOSITION_MS_PAR_CODE
  );
}

const minutes = (ms) => (ms / 60_000).toFixed(1);

function main() {
  const N = 500;
  const durees = [];
  const manches = [];
  const essais = [];
  for (let seed = 1; seed <= N; seed += 1) {
    const issue = jouerMatch(DEFAULT_OPTIONS, seed);
    durees.push(dureeEstimeeMs(issue));
    manches.push(issue.manches);
    essais.push(issue.guesses);
  }
  durees.sort((a, b) => a - b);
  const moyenne = (liste) => liste.reduce((a, b) => a + b, 0) / liste.length;
  const mediane = durees[Math.floor(durees.length / 2)];
  console.log(`${String(N)} matchs simulés, réglages par défaut :`);
  console.log(`  moyenne : ${minutes(moyenne(durees))} min`);
  console.log(`  médiane : ${minutes(mediane)} min`);
  console.log(`  p10-p90 : ${minutes(durees[Math.floor(N * 0.1)])} – ${minutes(durees[Math.floor(N * 0.9)])} min`);
  console.log(`  manches : ${moyenne(manches).toFixed(2)} en moyenne ; propositions : ${moyenne(essais).toFixed(1)} par match`);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
