import { fileURLToPath, URL } from 'node:url';

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const resolve = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@mastommind/engine': resolve('../engine/src/index.ts'),
      '@': resolve('./src'),
    },
  },
  server: {
    // Écoute sur toutes les interfaces : en développement, on veut pouvoir
    // ouvrir la table depuis un téléphone du même réseau.
    host: true,
    port: 5175,
    proxy: {
      '/socket.io': {
        target: 'http://localhost:3003',
        ws: true,
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: false,
    setupFiles: ['./src/lib/setupTests.ts'],
    server: {
      deps: {
        // `@tombp/arcade` est construit en `moduleResolution: bundler` : son
        // `dist/` importe `./fiches` sans extension, ce que Node ESM refuse et
        // qu'un empaqueteur résout sans broncher. Vitest externalise les
        // dépendances par défaut et tombait donc sur « Cannot find module ».
        // On le fait passer par Vite, comme le navigateur le fait déjà.
        inline: ['@tombp/arcade'],
      },
    },
  },
});
