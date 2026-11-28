/** Démarrage du salon local, pour le développement : un port, un processus. */

import { CHANNEL_PATH } from '@mastommind/engine';

import { createMastomMindServer } from './app.js';

// 3003 par défaut : 3002 est déjà pris par le voisin, et deux jeux qui se
// battent pour un port sont deux jeux dont un ne démarre pas.
const PORT = Number(process.env.PORT ?? 3003);

createMastomMindServer().listen(PORT, () => {
  console.log(`Le salon de MastomMind écoute sur ws://localhost:${String(PORT)}${CHANNEL_PATH}`);
});
