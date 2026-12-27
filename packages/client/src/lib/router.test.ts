import { describe, expect, it } from 'vitest';

import { invitationLink, parseRoute, tableHash } from './router.js';

describe('routage par fragment', () => {
  it('reconnaît une table et normalise la casse', () => {
    expect(parseRoute('#/t/abcd')).toEqual({ name: 'table', code: 'ABCD' });
    expect(parseRoute('#/t/ABCD')).toEqual({ name: 'table', code: 'ABCD' });
  });

  it('retombe sur l’accueil pour tout fragment non reconnu', () => {
    expect(parseRoute('')).toEqual({ name: 'home' });
    expect(parseRoute('#/')).toEqual({ name: 'home' });
    expect(parseRoute('#/t/ABC')).toEqual({ name: 'home' });
    expect(parseRoute('#/t/ABCDE')).toEqual({ name: 'home' });
    expect(parseRoute('#/t/AB-D')).toEqual({ name: 'home' });
    expect(parseRoute('#/table/ABCD')).toEqual({ name: 'home' });
  });

  it('reconnaît la partie sur un seul téléphone', () => {
    expect(parseRoute('#/local')).toEqual({ name: 'local' });
  });

  it('construit un fragment et un lien partageables', () => {
    expect(tableHash('abcd')).toBe('#/t/ABCD');
    expect(invitationLink('abcd', 'https://mastommind.example')).toBe(
      'https://mastommind.example/#/t/ABCD',
    );
  });

  it('fait l’aller-retour : un lien construit se relit', () => {
    expect(parseRoute(tableHash('WXYZ'))).toEqual({ name: 'table', code: 'WXYZ' });
  });
});
