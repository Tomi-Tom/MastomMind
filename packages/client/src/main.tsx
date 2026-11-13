import { MotionConfig } from 'motion/react';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { App } from './App.js';
import { qualite } from './lib/qualite/index.js';
import { Rideaux } from './components/Rideaux.js';
import './styles.css';

const container = document.getElementById('root');
if (container === null) {
  throw new Error('Point de montage introuvable : #root');
}

// Le palier de rendu : estimé tout de suite, sondé une seconde et demie plus
// tard, puis surveillé. Il publie `data-palier` et `data-mouvement` sur la racine.
qualite().demarrer();

createRoot(container).render(
  <StrictMode>
    {/* `reducedMotion="user"` neutralise les animations de transformation pour
        qui a demandé moins de mouvement au niveau du système. La file, elle,
        raccourcit les temps de pose : les deux réglages se complètent. */}
    <MotionConfig reducedMotion="user">
      {/* Le rideau est un frère de l'application, pas son parent : il se
          superpose et disparaît de lui-même en 320 ms. L'envelopper la
          démonterait à chaque changement de sens. */}
      <Rideaux />
      <App />
    </MotionConfig>
  </StrictMode>,
);
