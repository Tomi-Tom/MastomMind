/** Un seul téléphone : le bon joueur au bon moment, et jamais un code à l'écran. */

import { createSeededRng, DEFAULT_OPTIONS, type RoomOptions } from '@mastommind/engine';
import { beforeEach, describe, expect, it } from 'vitest';

import {
  chargerPartie,
  chargerReglages,
  envoiLocal,
  joueurAttendu,
  jouerLocal,
  nouvellePartie,
  oublierPartie,
  sauverPartie,
  sauverReglages,
  type CoupLocal,
  type PartieLocale,
} from './local.js';

const rng = createSeededRng(4);
const partie = (options: Partial<RoomOptions> = {}) =>
  nouvellePartie(['Tom', 'Léa'], { ...DEFAULT_OPTIONS, ...options }, rng);

/** Enchaîne des coups ; chacun revient au joueur attendu. */
function derouler(depart: PartieLocale, coups: CoupLocal[]): PartieLocale {
  return coups.reduce((p, coup) => jouerLocal(p, coup, rng).partie, depart);
}
const code = (...c: number[]): CoupLocal => ({ type: 'submit-code', code: c });
const essai = (...c: number[]): CoupLocal => ({ type: 'guess', guess: c });

describe('les deux codes, puis chacun son essai', () => {
  it('fait composer les deux joueurs l’un après l’autre, puis alterne les essais', () => {
    const p0 = partie();
    const premier = p0.state.firstCoder;
    const second = 1 - premier;
    expect(joueurAttendu(p0)).toBe(premier);

    const p1 = derouler(p0, [code(0, 1, 2, 3)]);
    expect(joueurAttendu(p1)).toBe(second);

    const p2 = derouler(p1, [code(5, 5, 4, 4)]);
    expect(p2.state.phase).toBe('guessing');
    expect(joueurAttendu(p2)).toBe(premier);

    const p3 = derouler(p2, [essai(0, 0, 0, 0)]);
    expect(p3.state.attempts[premier]).toHaveLength(1);
    expect(joueurAttendu(p3)).toBe(second);
  });

  it('laisse finir seul celui à qui il reste des essais', () => {
    let p = derouler(partie({ essais: 8 }), [code(0, 1, 2, 3), code(5, 5, 4, 4)]);
    for (let i = 0; i < 16; i += 1) {
      expect(joueurAttendu(p)).not.toBeNull();
      p = derouler(p, [essai(3, 3, 3, 3)]);
    }
    expect(p.state.phase).toBe('round-over');
    expect(p.state.roundWinner).toBeNull();
  });

  it('change de premier joueur à chaque manche, en un seul appui', () => {
    const p0 = partie();
    const fin = derouler(p0, [code(0, 1, 2, 3), code(5, 5, 4, 4), essai(5, 5, 4, 4)]);
    expect(fin.state.phase).toBe('round-over');
    expect(joueurAttendu(fin)).toBeNull();
    const suite = derouler(fin, [{ type: 'ready' }]);
    expect(suite.state.round).toBe(2);
    expect(joueurAttendu(suite)).toBe(1 - p0.state.firstCoder);
  });
});

describe('chacun son temps', () => {
  it('ne demande qu’un code à la fois, puis échange les rôles', () => {
    const p0 = partie({ mode: 'alterne' });
    const a = p0.state.firstCoder;
    const p1 = derouler(p0, [code(0, 1, 2, 3)]);
    expect(joueurAttendu(p1)).toBe(1 - a);
    // Il cherche seul, plusieurs fois de suite.
    const p2 = derouler(p1, [essai(0, 0, 0, 0)]);
    expect(joueurAttendu(p2)).toBe(1 - a);
    const p3 = derouler(p2, [essai(0, 1, 2, 3)]);
    expect(p3.state.phase).toBe('composing');
    expect(joueurAttendu(p3)).toBe(1 - a);
    expect(joueurAttendu(derouler(p3, [code(1, 1, 1, 1)]))).toBe(a);
  });
});

describe('le secret', () => {
  it('ne laisse sortir aucun code avant la fin de la manche, pas même celui du joueur actif', () => {
    let p = partie();
    const secrets = [code(0, 1, 2, 3), code(5, 5, 4, 4), essai(0, 0, 0, 0), essai(1, 1, 1, 1)];
    for (const coup of secrets) {
      const suite = jouerLocal(p, coup, rng);
      p = suite.partie;
      const envoi = envoiLocal(p, suite.events, 0);
      expect(envoi.game?.codes).toEqual([null, null]);
      expect(JSON.stringify(envoi)).not.toMatch(/\[0,1,2,3\]|\[5,5,4,4\]/);
    }
    const fin = jouerLocal(p, essai(5, 5, 4, 4), rng);
    expect(envoiLocal(fin.partie, fin.events, 0).game?.codes).toContainEqual([5, 5, 4, 4]);
  });
});

describe('la mémoire', () => {
  beforeEach(() => localStorage.clear());

  it('reprend la partie exactement où elle en était', () => {
    const p = derouler(partie(), [code(0, 1, 2, 3), code(5, 5, 4, 4), essai(0, 0, 0, 0)]);
    sauverPartie(p);
    expect(chargerPartie()).toEqual(p);
    oublierPartie();
    expect(chargerPartie()).toBeNull();
  });

  it('ignore une sauvegarde abîmée', () => {
    localStorage.setItem('mastommind.local', '{"v":1,"noms":["A","B"],"state":{}}');
    expect(chargerPartie()).toBeNull();
    localStorage.setItem('mastommind.local', 'pas du json');
    expect(chargerPartie()).toBeNull();
  });

  it('retient les prénoms', () => {
    sauverReglages({ noms: ['Tom', 'Léa'], options: DEFAULT_OPTIONS });
    expect(chargerReglages()?.noms).toEqual(['Tom', 'Léa']);
  });
});
