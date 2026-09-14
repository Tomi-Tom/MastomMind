/**
 * Le moteur audio sous jsdom, c'est-à-dire sans `AudioContext`.
 *
 * C'est le seul contrat qu'un test peut honnêtement tenir sur du son : qu'il
 * n'explose pas là où il ne peut pas jouer. Ce qu'on entend se règle à
 * l'oreille, pas dans un `expect`.
 */

import { describe, expect, it } from 'vitest';

import { audioDebloque, bus, reveiller, synchroniserVolume } from './moteur.js';

describe('moteur audio', () => {
  it('rend null sans AudioContext, sans lever', () => {
    expect(reveiller()).toBeNull();
    expect(bus()).toBeNull();
    expect(audioDebloque()).toBe(false);
  });

  it('accepte un réglage de volume avant tout contexte, sans lever', () => {
    expect(() => synchroniserVolume(0.4, false)).not.toThrow();
    expect(() => synchroniserVolume(0, true)).not.toThrow();
  });
});
