/**
 * Socle des tests de rendu (Vitest + jsdom).
 *
 * `globals: false` dans `vite.config.ts` : Testing Library ne trouve donc pas
 * `afterEach` tout seul et ne démonte rien entre deux tests. Sans ce nettoyage
 * explicite, le second `render` d'une suite retrouve le DOM du premier.
 */

import '@testing-library/jest-dom/vitest';

import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

afterEach(cleanup);
