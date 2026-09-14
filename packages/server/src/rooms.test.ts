/**
 * Tests d'intégration du gestionnaire de tables.
 *
 * Le `RoomManager` est piloté par un émetteur factice : aucun socket, aucun
 * réseau, mais exactement les mêmes appels que ceux d'`app.ts`. Ce qui est
 * vérifié ici, ce sont les décisions du **serveur** — composition de la table,
 * options, identité, minuteries, déconnexion — jamais les règles du jeu, qui
 * ont leurs propres tests dans le moteur.
 *
 * Le secret, lui, a son fichier à part : `leak.test.ts`.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { GameEvent, SyncPayload } from '@mastommind/engine';

import {
  COMPOSE_TIMEOUT_MS,
  DISCONNECT_GRACE_MS,
  PERSIST_DEBOUNCE_MS,
  READY_TIMEOUT_MS,
  RoomError,
  RoomManager,
  SNAPSHOT_VERSION,
  type RoomsSnapshot,
} from './rooms.js';

// Le robot réfléchit pour le confort des joueurs ; en test, ce confort est du
// temps mort.
process.env.MASTOMMIND_BOT_DELAY_MS = '1';

/** Émetteur d'essai : dernier `sync` par socket, et tout ce qui a été émis. */
function makeManager() {
  const last = new Map<string, SyncPayload>();
  const events: GameEvent[] = [];
  const notices: { socketId: string; message: string }[] = [];
  const manager = new RoomManager({
    toSocket: (socketId, payload) => {
      last.set(socketId, payload);
      if (socketId === 's0' && payload.events.length > 0) events.push(...payload.events);
    },
    notice: (socketId, message) => notices.push({ socketId, message }),
  });
  return { manager, last, events, notices };
}

type Context = ReturnType<typeof makeManager> & { host: { code: string; token: string } };

/** Table de deux humains, prêts à démarrer. */
function seated(options: unknown = {}): Context {
  const context = makeManager();
  const host = context.manager.createRoom('s0', 'Tom', options);
  context.manager.joinRoom('s1', host.code, 'Zoé');
  return { ...context, host };
}

/** Partie lancée, deux humains. */
function playing(options: unknown = {}): Context {
  const context = seated(options);
  context.manager.startGame('s0');
  return context;
}

function viewOf(context: Context, seat: number) {
  const payload = context.last.get(`s${String(seat)}`);
  if (!payload?.game) throw new Error(`aucune vue pour le siège ${String(seat)}`);
  return payload.game;
}

/** Le code composé par ce siège, lu dans sa propre vue (R104). */
function ownCode(context: Context, seat: number): number[] {
  const code = viewOf(context, seat).codes[seat];
  if (!code) throw new Error(`le siège ${String(seat)} n'a pas de code`);
  return code;
}

/** Une proposition sûrement fausse : elle diffère du code cherché en position 0. */
function wrongGuess(context: Context, seat: number): number[] {
  const target = ownCode(context, 1 - seat);
  const first = target[0] ?? 0;
  const options = viewOf(context, seat).options;
  return target.map((colour, index) => (index === 0 ? (first + 1) % options.couleurs : colour));
}

/** Les sièges qui doivent composer le font, avec un code choisi par le test. */
function composeBoth(context: Context): void {
  const options = viewOf(context, 0).options;
  const straight = Array.from({ length: options.colonnes }, (_, index) => index % options.couleurs);
  const reversed = [...straight].reverse();
  for (const seat of [0, 1]) {
    if (viewOf(context, seat).canSubmitCode) {
      context.manager.submitCode(`s${String(seat)}`, seat === 0 ? straight : reversed);
    }
  }
}

describe('composition de la table', () => {
  it('assoit l’hôte au siège 0 et lui donne un code à quatre lettres (R2)', () => {
    const { manager, last } = makeManager();
    const host = manager.createRoom('s0', 'Tom', {});
    expect(host.code).toMatch(/^[A-Z]{4}$/);
    const view = last.get('s0')?.room;
    expect(view?.players).toHaveLength(1);
    expect(view?.players[0]?.seat).toBe(0);
    expect(view?.players[0]?.isHost).toBe(true);
    // MastomMind se joue à deux, exactement (R1, D1).
    expect(view?.minPlayers).toBe(2);
    expect(view?.maxPlayers).toBe(2);
    expect(view?.reconnectGraceMs).toBe(DISCONNECT_GRACE_MS);
  });

  it('refuse un troisième joueur (R1)', () => {
    const context = seated();
    expect(() => context.manager.joinRoom('s2', context.host.code, 'Max')).toThrow(/complète/);
  });

  it('refuse de démarrer seul et réserve le lancement à l’hôte', () => {
    const solo = makeManager();
    solo.manager.createRoom('a0', 'Tom', {});
    expect(() => solo.manager.startGame('a0')).toThrow(/à deux/);
    const context = seated();
    expect(() => context.manager.startGame('s1')).toThrow(/hôte/);
    context.manager.startGame('s0');
    expect(context.last.get('s1')?.room.status).toBe('playing');
  });

  it('échange les deux joueurs de place au salon', () => {
    const context = seated();
    context.manager.setSeat('s1', 0);
    const players = context.last.get('s0')?.room.players ?? [];
    expect(players.find((player) => player.name === 'Zoé')?.seat).toBe(0);
    expect(players.find((player) => player.name === 'Tom')?.seat).toBe(1);
  });

  it('refuse un siège hors des deux places', () => {
    const context = seated();
    expect(() => context.manager.setSeat('s0', 2)).toThrow(/Siège invalide/);
    expect(() => context.manager.setSeat('s0', 'zéro')).toThrow(/Siège invalide/);
  });
});

describe('options', () => {
  it('laisse le moteur corriger « sans doublon » (R18, R19)', () => {
    const { manager, last } = makeManager();
    // 6 colonnes sans doublon avec 4 couleurs : aucun code n'existe. Le serveur
    // ne recopie pas la règle, il appelle `sanitizeOptions`, qui relève les
    // couleurs plutôt que de raccourcir le code (D6).
    manager.createRoom('s0', 'Tom', { colonnes: 6, couleurs: 4, doublons: false });
    const options = last.get('s0')?.room.options;
    expect(options?.colonnes).toBe(6);
    expect(options?.couleurs).toBe(6);
  });

  it('ignore une clé inconnue et retombe sur les défauts (R15, R16)', () => {
    const { manager, last } = makeManager();
    manager.createRoom('s0', 'Tom', { mode: 'triple', manches: 4, essais: 12, triche: true });
    const options = last.get('s0')?.room.options;
    expect(options?.mode).toBe('simultane');
    expect(options?.manches).toBe(3);
    expect(options?.essais).toBe(12);
    expect(options).not.toHaveProperty('triche');
  });

  it('réserve les options à l’hôte et les fige au démarrage (D21)', () => {
    const context = seated();
    expect(() => context.manager.setOptions('s1', { manches: 5 })).toThrow(/hôte/);
    context.manager.setOptions('s0', { manches: 5, mode: 'alterne' });
    context.manager.startGame('s0');
    expect(viewOf(context, 0).options.mode).toBe('alterne');
    expect(viewOf(context, 0).target).toBe(3);
    expect(() => context.manager.setOptions('s0', { manches: 1 })).toThrow(/en cours/);
  });
});

describe('identité et reconnexion', () => {
  it('ne diffuse jamais le jeton de reconnexion à l’autre joueur', () => {
    const { manager, last } = makeManager();
    const host = manager.createRoom('s0', 'Tom', {});
    const guest = manager.joinRoom('s1', host.code, 'Zoé');
    const seenByGuest = JSON.stringify(last.get('s1'));
    expect(seenByGuest).not.toContain(host.token);
    expect(seenByGuest).toContain(host.playerId);
    expect(guest.token).not.toBe(guest.playerId);
  });

  it('ne laisse pas reprendre une place avec l’identifiant public d’autrui', () => {
    const { manager } = makeManager();
    const host = manager.createRoom('s0', 'Tom', {});
    const intrus = manager.joinRoom('s9', host.code, 'Intrus', host.playerId);
    expect(intrus.playerId).not.toBe(host.playerId);
  });

  it('restitue siège, code soumis et historique après une coupure (R136)', () => {
    const context = playing();
    composeBoth(context);
    context.manager.guess('s0', wrongGuess(context, 0));
    const before = viewOf(context, 0);

    const token = context.host.token;
    context.manager.disconnect('s0');
    const back = context.manager.joinRoom('s7', context.host.code, 'Tom', token);
    const after = context.last.get('s7')?.game;

    expect(back.code).toBe(context.host.code);
    expect(after?.seat).toBe(0);
    expect(after?.codes[0]).toEqual(before.codes[0]);
    expect(after?.myAttempts).toEqual(before.myAttempts);
  });

  it('libère la place d’un joueur qui se déconnecte du salon', () => {
    const context = seated();
    context.manager.disconnect('s1');
    expect(context.last.get('s0')?.room.players).toHaveLength(1);
  });

  it('distingue deux joueurs qui choisissent le même pseudo', () => {
    const { manager, last } = makeManager();
    const host = manager.createRoom('s0', 'Tom', {});
    manager.joinRoom('s1', host.code, 'Tom');
    const names = (last.get('s0')?.room.players ?? []).map((player) => player.name);
    expect(new Set(names).size).toBe(2);
  });
});

describe('actions de jeu', () => {
  it('passe en `guessing` quand les deux codes sont soumis (R67)', () => {
    const context = playing();
    expect(viewOf(context, 0).phase).toBe('composing');
    composeBoth(context);
    expect(viewOf(context, 0).phase).toBe('guessing');
    expect(context.events.filter((event) => event.type === 'code-submitted')).toHaveLength(2);
  });

  it('traduit le code machine du moteur dans l’erreur rendue (R120)', () => {
    const context = playing();
    try {
      context.manager.submitCode('s0', [0, 1, 2]);
      expect.unreachable('un code de trois colonnes doit être refusé');
    } catch (error) {
      expect(error).toBeInstanceOf(RoomError);
      expect((error as RoomError).code).toBe('BAD_LENGTH');
    }
    expect(() => context.manager.submitCode('s0', [0, 1, 2, 99])).toThrow(/hors domaine/);
    expect(() => context.manager.submitCode('s0', 'rouge')).toThrow(/invalide/);
    // Aucune de ces tentatives n'a rien coûté (R121, D20).
    expect(viewOf(context, 0).canSubmitCode).toBe(true);
  });

  it('refuse une proposition hors phase et une action d’un siège qui n’a rien à jouer', () => {
    const context = playing({ mode: 'alterne' });
    expect(() => context.manager.guess('s0', [0, 1, 2, 3])).toThrow(/pas dans cette phase/);
    const coder = viewOf(context, 0).coders[0] ?? 0;
    const idle = 1 - coder;
    expect(() => context.manager.submitCode(`s${String(idle)}`, [0, 1, 2, 3])).toThrow(
      /pas de code à composer/,
    );
  });

  it('ne coûte aucun essai à une action illégale (R121)', () => {
    const context = playing();
    composeBoth(context);
    context.manager.guess('s0', wrongGuess(context, 0));
    expect(() => context.manager.guess('s0', [0, 1])).toThrow(RoomError);
    expect(viewOf(context, 0).attemptsUsed[0]).toBe(1);
  });

  it('donne la manche au premier qui trouve, l’ordre d’arrivée arbitre (R71, R75, R146)', () => {
    const context = playing();
    composeBoth(context);
    // Les deux trouvent à la proposition numéro 1 ; c'est l'ordre d'application
    // qui tranche, et le second tombe sur une manche déjà close.
    context.manager.guess('s1', ownCode(context, 0));
    expect(() => context.manager.guess('s0', ownCode(context, 1))).toThrow(/pas dans cette phase/);
    expect(viewOf(context, 0).roundWinner).toBe(1);
    expect(viewOf(context, 0).scores).toEqual([0, 1]);
    expect(context.events.some((event) => event.type === 'code-cracked')).toBe(true);
    expect(context.events.some((event) => event.type === 'round-over')).toBe(true);
  });

  it('transmet une proposition à son auteur et au propriétaire du code visé (R105, R127)', () => {
    const context = playing();
    composeBoth(context);
    const guess = wrongGuess(context, 0);
    context.manager.guess('s0', guess);

    // Le siège 0 relit sa propre proposition (R106), le siège 1 la voit arriver
    // sur son code (R105) : les deux reçoivent l'événement en entier.
    for (const seat of [0, 1]) {
      const events = context.last.get(`s${String(seat)}`)?.events ?? [];
      const made = events.find((event) => event.type === 'guess-made');
      expect(made?.type === 'guess-made' && made.guess).toEqual(guess);
      expect(made?.type === 'guess-made' && made.index).toBe(0);
    }
    expect(viewOf(context, 1).attemptsOnMyCode).toHaveLength(1);
    expect(viewOf(context, 1).myAttempts).toHaveLength(0);
    // Le nombre d'essais de l'adversaire est public, jamais son contenu secret.
    expect(viewOf(context, 1).attemptsUsed).toEqual([1, 0]);
  });

  it('joint l’horodatage serveur à chaque diffusion', () => {
    const before = Date.now();
    const context = playing();
    const payload = context.last.get('s0');
    expect(payload?.serverNow).toBeGreaterThanOrEqual(before);
    // `round-started` est émis par le serveur juste après `createGame` (R125).
    expect(context.events[0]?.type).toBe('round-started');
  });
});

describe('minuteries', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('tire un code au hasard pour qui n’a pas composé à temps', () => {
    const context = playing();
    context.manager.submitCode('s1', [0, 1, 2, 3]);
    expect(viewOf(context, 0).phase).toBe('composing');

    vi.advanceTimersByTime(COMPOSE_TIMEOUT_MS + 100);

    const view = viewOf(context, 0);
    expect(view.phase).toBe('guessing');
    expect(view.codes[0]).toHaveLength(4);
    expect(context.notices.some((entry) => /pas composé à temps/.test(entry.message))).toBe(true);
  });

  it('ne joue jamais de proposition à ma place, même après une heure sans agir (H6)', () => {
    const context = playing();
    composeBoth(context);
    vi.advanceTimersByTime(60 * 60_000);
    const view = viewOf(context, 0);
    expect(view.attemptsUsed).toEqual([0, 0]);
    expect(view.myAttempts).toHaveLength(0);
    expect(view.canGuess).toBe(true);
  });

  it('ne remet pas mon compte à rebours à zéro quand l’adversaire joue', () => {
    const context = playing();
    vi.advanceTimersByTime(COMPOSE_TIMEOUT_MS - 20_000);
    // L'action de l'adversaire relance l'armement des minuteries : mon horloge
    // doit reprendre là où elle en était, pas repartir à soixante secondes.
    context.manager.submitCode('s1', [0, 1, 2, 3]);
    expect(viewOf(context, 0).canSubmitCode).toBe(true);
    vi.advanceTimersByTime(19_000);
    expect(viewOf(context, 0).canSubmitCode).toBe(true);
    vi.advanceTimersByTime(2_000);
    expect(viewOf(context, 0).canSubmitCode).toBe(false);
  });

  it('envoie le `ready` manquant plutôt que de figer le match (R97)', () => {
    const context = playing({ manches: 3 });
    composeBoth(context);
    context.manager.guess('s1', ownCode(context, 0));
    expect(viewOf(context, 0).phase).toBe('round-over');
    context.manager.ready('s1');

    vi.advanceTimersByTime(READY_TIMEOUT_MS + 100);

    const view = viewOf(context, 0);
    expect(view.phase).toBe('composing');
    expect(view.round).toBe(2);
  });

  it('gèle la table tant qu’un joueur est absent (R135, R137)', () => {
    const context = playing();
    context.manager.submitCode('s1', [0, 1, 2, 3]);
    context.manager.disconnect('s0');

    // Bien au-delà du temps de composition : rien ne doit bouger, ni phase, ni
    // essai, ni code tiré d'office.
    vi.advanceTimersByTime(DISCONNECT_GRACE_MS - 1_000);
    const frozen = context.last.get('s1')?.game;
    expect(frozen?.phase).toBe('composing');
    expect(frozen?.submitted).toEqual([false, true]);

    context.manager.joinRoom('s0', context.host.code, 'Tom', context.host.token);
    // Le retour rend l'horloge là où elle était : il reste le temps de composer.
    expect(viewOf(context, 0).canSubmitCode).toBe(true);
    vi.advanceTimersByTime(COMPOSE_TIMEOUT_MS + 100);
    expect(viewOf(context, 0).phase).toBe('guessing');
  });
});

describe('déconnexion et abandon', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('ouvre un délai de reconnexion et le publie (R135)', () => {
    const context = playing();
    const now = Date.now();
    context.manager.disconnect('s1');
    const absent = context.last
      .get('s0')
      ?.room.players.find((player) => player.name === 'Zoé');
    expect(absent?.connected).toBe(false);
    expect(absent?.disconnectedUntil).toBe(now + DISCONNECT_GRACE_MS);
  });

  it('prononce le forfait à l’expiration, sans fabriquer de manche gagnée (R138, D10)', () => {
    const context = playing({ manches: 3 });
    composeBoth(context);
    context.manager.guess('s0', ownCode(context, 1));
    expect(viewOf(context, 0).scores).toEqual([1, 0]);
    context.manager.ready('s0');
    context.manager.ready('s1');
    composeBoth(context);

    context.manager.disconnect('s1');
    vi.advanceTimersByTime(DISCONNECT_GRACE_MS + 100);

    const view = viewOf(context, 0);
    expect(view.phase).toBe('match-over');
    expect(view.winner).toBe(0);
    // La manche en cours est annulée : le score reste celui des manches jouées.
    expect(view.scores).toEqual([1, 0]);
    expect(context.last.get('s0')?.room.status).toBe('finished');
    const over = context.events.filter((event) => event.type === 'match-over');
    expect(over).toHaveLength(1);
    // Les codes de la manche annulée sont révélés (R142).
    expect(view.codes[1]).not.toBeNull();
  });

  it('n’attribue le match à personne si les deux sont absents (R141)', () => {
    const context = playing();
    context.manager.disconnect('s0');
    context.manager.disconnect('s1');
    vi.advanceTimersByTime(DISCONNECT_GRACE_MS + 100);
    context.manager.joinRoom('s5', context.host.code, 'Tom', context.host.token);
    const view = context.last.get('s5')?.game;
    expect(view?.phase).toBe('match-over');
    expect(view?.winner).toBeNull();
  });

  it('traite l’abandon explicite comme un délai dépassé (R140)', () => {
    const context = playing();
    context.manager.resign('s1');
    const view = viewOf(context, 0);
    expect(view.phase).toBe('match-over');
    expect(view.winner).toBe(0);
    expect(view.scores).toEqual([0, 0]);
    expect(() => context.manager.resign('s1')).toThrow(/Aucune partie/);
  });

  it('traite le départ en cours de partie comme un abandon, sans robot remplaçant', () => {
    const context = playing();
    context.manager.leave('s1');
    const view = viewOf(context, 0);
    expect(view.phase).toBe('match-over');
    expect(view.winner).toBe(0);
    expect(context.last.get('s0')?.room.players).toHaveLength(1);
  });

  /**
   * Le bilan de fin de match est le meilleur écran du jeu : deux codes révélés
   * et la phrase qui dit comment chacun est tombé. Un rechargement — F5, un
   * téléphone qui verrouille l'onglet, un réseau qui cligne — ne doit pas le
   * faire disparaître pour de bon.
   *
   * La table finie n'est pas une table quittée : elle porte encore « Rejouer ».
   */
  it('garde la place de qui recharge après le match, et lui rend le bilan', () => {
    const context = playing({ manches: 1 });
    composeBoth(context);
    context.manager.guess('s0', ownCode(context, 1));
    expect(viewOf(context, 0).phase).toBe('match-over');
    expect(context.last.get('s0')?.room.status).toBe('finished');

    // F5 : le socket tombe, puis revient avec le même jeton.
    context.manager.disconnect('s0');
    context.manager.joinRoom('s2', context.host.code, 'Tom', context.host.token);

    const reprise = context.last.get('s2');
    expect(reprise?.game?.phase).toBe('match-over');
    // Les deux codes sont toujours là, et la table toujours à deux.
    expect(reprise?.game?.codes.every((code) => code !== null)).toBe(true);
    expect(reprise?.room.players).toHaveLength(2);
  });
});

describe('robot', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('réserve le robot à l’hôte et n’en installe qu’un', () => {
    const { manager, last } = makeManager();
    const host = manager.createRoom('s0', 'Tom', {});
    manager.joinRoom('s1', host.code, 'Zoé');
    expect(() => manager.addBot('s1', 1)).toThrow(/hôte/);
    expect(() => manager.addBot('s0', 1)).toThrow(/complète/);

    const solo = makeManager();
    solo.manager.createRoom('a0', 'Tom', {});
    solo.manager.addBot('a0');
    const players = solo.last.get('a0')?.room.players ?? [];
    expect(players.filter((player) => player.isBot)).toHaveLength(1);
    // Un robot n'est jamais un joueur déconnecté.
    expect(players.every((player) => player.connected)).toBe(true);
    solo.manager.removeBot('a0');
    expect(() => solo.manager.removeBot('a0')).toThrow(/Aucun robot/);
  });

  it('mène un match complet contre le robot, qui ne joue que sur sa vue', () => {
    const { manager, last } = makeManager();
    manager.createRoom('s0', 'Tom', { manches: 1, colonnes: 3, couleurs: 4, essais: 8 });
    manager.addBot('s0');
    manager.startGame('s0');

    // L'humain ne joue jamais : ses échéances tombent et le serveur agit à sa
    // place. Le robot, lui, compose et cherche tout seul.
    for (let step = 0; step < 200; step += 1) {
      if (last.get('s0')?.room.status !== 'playing') break;
      vi.advanceTimersByTime(COMPOSE_TIMEOUT_MS);
    }

    const payload = last.get('s0');
    expect(payload?.room.status).toBe('finished');
    expect(payload?.game?.phase).toBe('match-over');
    expect(payload?.game?.winner).not.toBeUndefined();
    expect((payload?.game?.attemptsUsed[1] ?? 0) > 0).toBe(true);
  });
});

describe('revanche', () => {
  it('refuse la revanche tant que le match court, puis rouvre le salon', () => {
    const context = playing({ manches: 1 });
    expect(() => context.manager.rematch('s0')).toThrow(/pas terminé/);
    expect(() => context.manager.startGame('s0')).toThrow(/déjà lancée/);

    composeBoth(context);
    context.manager.guess('s0', ownCode(context, 1));
    expect(context.last.get('s0')?.room.status).toBe('finished');
    expect(() => context.manager.rematch('s1')).toThrow(/hôte/);

    context.manager.rematch('s0');
    expect(context.last.get('s0')?.room.status).toBe('lobby');
    expect(context.last.get('s0')?.game).toBeNull();
    context.manager.setOptions('s0', { mode: 'alterne' });
    context.manager.startGame('s0');
    expect(viewOf(context, 0).options.mode).toBe('alterne');
    expect(viewOf(context, 0).scores).toEqual([0, 0]);
  });
});

describe('garde-fous de ressources', () => {
  it('bride sur l’origine, pas sur le socket', () => {
    const { manager } = makeManager();
    for (let index = 0; index < 20; index += 1) {
      manager.createRoom(`socket-${String(index)}`, `Tom${String(index)}`, {}, '203.0.113.7');
    }
    expect(() => manager.createRoom('socket-neuf', 'Tom', {}, '203.0.113.7')).toThrow(
      /Trop de tables/,
    );
    manager.createRoom('socket-autre', 'Zoé', {}, '203.0.113.8');
  });

  it('ne consomme pas de quota quand la création est refusée', () => {
    const { manager } = makeManager();
    for (let index = 0; index < 20; index += 1) {
      manager.createRoom(`socket-${String(index)}`, `Tom${String(index)}`, {}, '198.51.100.4');
    }
    for (let index = 0; index < 15; index += 1) {
      expect(() =>
        manager.createRoom(`socket-x${String(index)}`, 'Tom', {}, '198.51.100.4'),
      ).toThrow(/Trop de tables ouvertes/);
    }
    manager.leave('socket-0');
    manager.createRoom('socket-neuf', 'Tom', {}, '198.51.100.4');
  });

  it('détache le socket de sa table précédente quand il en crée une autre', () => {
    const { manager } = makeManager();
    const first = manager.createRoom('s0', 'Tom', {});
    manager.createRoom('s0', 'Tom', {});
    expect(() => manager.joinRoom('s1', first.code, 'Zoé')).toThrow(/Aucune table/);
  });

  it('refuse un code de table mal formé, un pseudo vide, une action sans table', () => {
    const { manager } = makeManager();
    expect(() => manager.joinRoom('s1', 'TROP_LONG', 'Tom')).toThrow(/Code invalide/);
    expect(() => manager.joinRoom('s1', 'ZZZZ', 'Tom')).toThrow(/Aucune table/);
    expect(() => manager.createRoom('s0', 42, {})).toThrow(RoomError);
    expect(() => manager.createRoom('s0', '   ', {})).toThrow(/pseudo/);
    expect(() => manager.guess('inconnu', [0, 1, 2, 3])).toThrow(/aucune table/);
  });
});

/**
 * La persistance.
 *
 * Un audit l'a relevé : MastomMind perdait toutes ses tables au moindre
 * redéploiement, et l'absence d'un joueur gelait la partie avant de la donner
 * perdue. Les deux se rejoignent — un redéploiement, c'est une absence
 * involontaire pour tout le monde à la fois. Ranger l'état ne suffit donc pas :
 * il faut aussi qu'en revenant, chacun retrouve un délai de reconnexion entier.
 */
describe('persistance des tables', () => {
  /** Un magasin d'essai : il garde ce qu'on lui donne, et rien de plus. */
  function makeStore() {
    const written: RoomsSnapshot[] = [];
    return { written, store: { save: (snapshot: RoomsSnapshot) => written.push(snapshot) } };
  }

  it('ne range rien quand aucun magasin n’est fourni', () => {
    const { manager } = makeManager();
    const host = manager.createRoom('s0', 'Tom', {});
    // L'instantané reste consultable — c'est l'écriture qui n'a pas lieu.
    expect(manager.snapshot().rooms.map((room) => room.code)).toEqual([host.code]);
    expect(() => manager.flush()).not.toThrow();
  });

  it('regroupe les écritures plutôt que d’en faire une par diffusion', () => {
    vi.useFakeTimers();
    try {
      const { written, store } = makeStore();
      const manager = new RoomManager({ toSocket: () => undefined, notice: () => undefined }, store);
      const host = manager.createRoom('s0', 'Tom', {});
      manager.joinRoom('s1', host.code, 'Zoé');
      manager.setSeat('s1', 0);
      expect(written).toHaveLength(0);
      vi.advanceTimersByTime(PERSIST_DEBOUNCE_MS + 10);
      expect(written).toHaveLength(1);
      expect(written[0]?.rooms).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('rend siège, code soumis et historique après un redémarrage (R136)', () => {
    const { store } = makeStore();
    const before = new RoomManager({ toSocket: () => undefined, notice: () => undefined }, store);
    const host = before.createRoom('s0', 'Tom', { mode: 'simultane', manches: 3 });
    const guest = before.joinRoom('s1', host.code, 'Zoé');
    before.startGame('s0');
    const snapshot = before.snapshot();

    // Un processus tout neuf : rien en mémoire, seulement l'instantané.
    const after = makeManager();
    expect(after.manager.restore(snapshot)).toBe(1);
    // Une table déjà présente n'est jamais écrasée par une copie sur disque.
    expect(after.manager.restore(snapshot)).toBe(0);

    const back = after.manager.joinRoom('n0', host.code, 'Tom', host.token);
    expect(back.playerId).toBe(host.playerId);
    const view = after.last.get('n0');
    expect(view?.room.status).toBe('playing');
    expect(view?.game?.seat).toBe(0);
    expect(view?.room.players.map((player) => player.name)).toEqual(['Tom', 'Zoé']);
    // Le jeton de l'invité ouvre toujours sa place, et pas une autre.
    expect(after.manager.joinRoom('n1', host.code, 'Zoé', guest.token).playerId).toBe(
      guest.playerId,
    );
  });

  it('rend un délai de reconnexion entier plutôt qu’un forfait immédiat (R135)', () => {
    vi.useFakeTimers();
    try {
      const before = makeManager();
      const host = before.manager.createRoom('s0', 'Tom', { mode: 'simultane' });
      before.manager.joinRoom('s1', host.code, 'Zoé');
      before.manager.startGame('s0');
      const snapshot = before.manager.snapshot();

      const after = makeManager();
      after.manager.restore(snapshot);
      // Juste avant l'échéance, la table tient encore : c'est la fenêtre dont
      // les joueurs ont besoin pour que leur client se reconnecte tout seul.
      vi.advanceTimersByTime(DISCONNECT_GRACE_MS - 1_000);
      after.manager.joinRoom('n0', host.code, 'Tom', host.token);
      expect(after.last.get('n0')?.room.status).toBe('playing');
      expect(after.last.get('n0')?.room.players[0]?.disconnectedUntil).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('prononce le forfait si personne ne revient (R138)', () => {
    vi.useFakeTimers();
    try {
      const before = makeManager();
      const host = before.manager.createRoom('s0', 'Tom', { mode: 'simultane' });
      before.manager.joinRoom('s1', host.code, 'Zoé');
      before.manager.startGame('s0');

      const after = makeManager();
      after.manager.restore(before.manager.snapshot());
      vi.advanceTimersByTime(DISCONNECT_GRACE_MS + 1_000);
      after.manager.joinRoom('n0', host.code, 'Tom', host.token);
      expect(after.last.get('n0')?.room.status).toBe('finished');
    } finally {
      vi.useRealTimers();
    }
  });

  it('ne rend pas son compte à rebours au maximum à qui a vu le serveur tomber', () => {
    vi.useFakeTimers();
    try {
      const before = makeManager();
      const host = before.manager.createRoom('s0', 'Tom', { mode: 'simultane' });
      const guest = before.manager.joinRoom('s1', host.code, 'Zoé');
      before.manager.startGame('s0');
      vi.advanceTimersByTime(20_000);

      const stored = before.manager.snapshot().rooms[0]?.players[0];
      // Vingt secondes consommées sur soixante : il en reste quarante, et c'est
      // ce chiffre-là qui doit survivre au redémarrage. Sinon, faire tomber le
      // serveur deviendrait une façon de gagner du temps de réflexion.
      expect(stored?.actionLeft).toBeGreaterThan(35_000);
      expect(stored?.actionLeft).toBeLessThan(45_000);

      const after = makeManager();
      after.manager.restore(before.manager.snapshot());
      // Les deux reviennent : la table dégèle et les échéances repartent d'où
      // elles s'étaient arrêtées, pas de zéro.
      after.manager.joinRoom('n0', host.code, 'Tom', host.token);
      after.manager.joinRoom('n1', host.code, 'Zoé', guest.token);
      const deadline = after.last.get('n0')?.room.deadlines[0];
      expect(deadline).not.toBeNull();
      expect((deadline ?? 0) - Date.now()).toBeLessThan(45_000);
      expect((deadline ?? 0) - Date.now()).toBeGreaterThan(35_000);
    } finally {
      vi.useRealTimers();
    }
  });

  it('ignore un instantané d’une autre version, ou informe', () => {
    const { manager } = makeManager();
    expect(manager.restore(null)).toBe(0);
    expect(manager.restore({ version: 99, rooms: [{ code: 'AAAA', players: [] }] })).toBe(0);
    expect(manager.restore({ version: SNAPSHOT_VERSION, rooms: 'pas un tableau' })).toBe(0);
    // Une table mal formée est écartée sans emporter les autres.
    expect(
      manager.restore({
        version: SNAPSHOT_VERSION,
        savedAt: Date.now(),
        rooms: [{ code: 42 }, { code: 'BBBB', hostId: '', status: 'lobby', options: {}, origin: '', players: [], game: null }],
      }),
    ).toBe(1);
  });

  it('oublie une table recyclée plutôt que de la ressusciter', () => {
    vi.useFakeTimers();
    try {
      const { written, store } = makeStore();
      const manager = new RoomManager({ toSocket: () => undefined, notice: () => undefined }, store);
      const host = manager.createRoom('s0', 'Tom', {});
      manager.leave('s0');
      manager.flush();
      expect(written.at(-1)?.rooms.some((room) => room.code === host.code)).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});
