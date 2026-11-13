/**
 * File d'affichage : elle étale dans le temps ce que le serveur envoie d'un bloc.
 *
 * Le serveur est autoritaire et va plus vite que l'œil. Un seul `sync` peut
 * contenir la proposition de l'adversaire, son verdict, le code cassé, la fin
 * de la manche et la fin du match : appliqué tel quel, tout serait déjà fini
 * avant d'avoir commencé. On découpe donc chaque charge utile en *battements*,
 * joués l'un après l'autre, chacun tenu le temps qu'on le lise.
 *
 * L'affichage a donc un léger retard sur la vérité. C'est exactement ce qu'on
 * veut : rien n'apparaît sans avoir été annoncé. Le dernier battement d'une
 * charge utile recale systématiquement l'affichage sur l'état du serveur —
 * c'est ce qui rend la file auto-réparatrice après une reconnexion ou un
 * évènement manqué.
 */

import { eventHoldMs, type GameEvent, type SyncPayload } from '@mastommind/engine';

/**
 * Combien de propositions d'un siège sont visibles après ce battement.
 *
 * On révèle par *compte* et non par contenu : la vue du serveur porte déjà
 * l'historique complet (`myAttempts`, `attemptsOnMyCode`), et le seul rôle de
 * la file est de décider jusqu'où l'écran a le droit de le lire.
 */
export interface Reveal {
  seat: number;
  count: number;
}

/**
 * Une étape d'affichage.
 *
 * `event` est l'évènement mis en scène, ou `null` pour le battement de clôture
 * qui recale l'affichage sur l'état du serveur. `hold` dit combien de temps ce
 * battement reste avant le suivant.
 */
export interface Beat {
  event: GameEvent | null;
  reveal: Reveal[];
  hold: number;
}

/** Arrondi commun : un battement dure au moins un souffle, jamais zéro. */
function scaled(ms: number, tempo: number): number {
  return Math.max(1, Math.round(ms * tempo));
}

/**
 * Découpe les évènements d'un `sync` en battements.
 *
 * Fonction pure : c'est elle qui porte tout le rythme du jeu, donc c'est elle
 * qu'on teste. `tempo` la comprime — on l'abaisse quand le système demande
 * moins de mouvement, sans jamais supprimer d'étape : l'ordre des évènements
 * est une information, pas un effet.
 */
export function expand(payload: SyncPayload, tempo = 1): Beat[] {
  const beats: Beat[] = [];

  for (const event of payload.events) {
    // Le temps de pose vient du moteur (`pacing.ts`) : le serveur l'utilise
    // pour estimer quand l'écran a fini de raconter un coup, et les deux bouts
    // du fil doivent en avoir le même exemplaire.
    const colonnes = event.type === 'guess-made' ? event.guess.length : payload.room.options.colonnes;
    const hold = eventHoldMs(event, colonnes);
    switch (event.type) {
      case 'round-started':
        // Nouvelle manche : les deux historiques repartent de zéro à l'écran
        // avant que la moindre proposition ne s'y pose (R11).
        beats.push({
          event,
          reveal: event.codersSeat.map((seat) => ({ seat, count: 0 })),
          hold: scaled(hold, tempo),
        });
        break;

      case 'guess-made':
        // `index` compte à partir de zéro (R12) : la proposition d'index `i`
        // porte le total visible à `i + 1`. Le temps de pose couvre déjà toute
        // la révélation — pions, pastilles, chiffres — puis la lecture.
        beats.push({
          event,
          reveal: [{ seat: event.seat, count: event.index + 1 }],
          hold: scaled(hold, tempo),
        });
        break;

      // Les autres ne révèlent aucune proposition : ils occupent l'écran, et
      // c'est tout leur rôle.
      case 'code-submitted':
      case 'code-cracked':
      case 'attempts-exhausted':
      case 'round-over':
      case 'match-over':
        beats.push({ event, reveal: [], hold: scaled(hold, tempo) });
        break;
    }
  }

  beats.push({ event: null, reveal: [], hold: 0 });
  return beats;
}

/** Ce que la file pilote. Injecté pour rester testable hors de React. */
export interface SyncSink {
  /** Pose l'état serveur : table, partie, horloge. Appelé au début d'une charge utile. */
  applyState: (payload: SyncPayload) => void;
  /** Joue un battement : ce qui devient visible, mise en scène de l'évènement. */
  playBeat: (beat: Beat) => void;
  /** Vrai tant que l'affichage n'a pas rattrapé le serveur : on neutralise les actions. */
  setSyncing: (syncing: boolean) => void;
}

/**
 * Planificateur, sous forme de fonction qui rend son propre annulateur.
 *
 * Renvoyer l'annulateur plutôt qu'un identifiant évite d'avoir à nommer le type
 * de poignée de `setTimeout`, qui diffère entre le navigateur et Node.
 */
export type Scheduler = (run: () => void, ms: number) => () => void;

const defaultScheduler: Scheduler = (run, ms) => {
  const id = setTimeout(run, ms);
  return () => clearTimeout(id);
};

export interface SyncQueueOptions {
  tempo?: number;
  scheduler?: Scheduler;
}

export interface SyncQueue {
  push: (payload: SyncPayload) => void;
  /** Vide la file sans jouer la suite : changement de table, déconnexion. */
  clear: () => void;
  /** Nombre de charges utiles encore en attente, hors celle en cours. */
  pending: () => number;
}

export function createSyncQueue(sink: SyncSink, options: SyncQueueOptions = {}): SyncQueue {
  const tempo = options.tempo ?? 1;
  const schedule = options.scheduler ?? defaultScheduler;

  const payloads: SyncPayload[] = [];
  let beats: Beat[] = [];
  let cancel: (() => void) | null = null;
  let running = false;

  const advance = (): void => {
    cancel = null;
    const beat = beats.shift();
    if (beat !== undefined) {
      sink.playBeat(beat);
      // Plus rien à jouer : on rend la main tout de suite, sans attendre la
      // pose du dernier battement, qui ne masque plus rien.
      if (beats.length === 0 && payloads.length === 0) {
        running = false;
        sink.setSyncing(false);
        return;
      }
      cancel = schedule(advance, beat.hold);
      return;
    }

    const payload = payloads.shift();
    if (payload === undefined) {
      running = false;
      sink.setSyncing(false);
      return;
    }
    sink.applyState(payload);
    beats = expand(payload, tempo);
    advance();
  };

  return {
    push(payload) {
      payloads.push(payload);
      if (running) {
        sink.setSyncing(true);
        return;
      }
      running = true;
      sink.setSyncing(true);
      advance();
    },
    clear() {
      payloads.length = 0;
      beats = [];
      if (cancel) cancel();
      cancel = null;
      running = false;
      sink.setSyncing(false);
    },
    pending() {
      return payloads.length;
    },
  };
}
