/** Démarrage autonome : un port, un process, le client statique servi avec. */

import { createMastomMindServer, SOCKET_PATH } from './app.js';

// 3003 par défaut : 3002 est déjà pris par le voisin, et deux jeux qui se
// battent pour un port sont deux jeux dont un ne démarre pas.
const PORT = Number(process.env.PORT ?? 3003);

createMastomMindServer().listen(PORT, () => {
  console.log(`MastomMind écoute sur http://localhost:${String(PORT)} (canal ${SOCKET_PATH})`);
});
