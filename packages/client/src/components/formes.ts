/**
 * Les formes des fiches.
 *
 * Un Mastermind qui ne se joue qu'à la teinte est injouable pour un daltonien,
 * et illisible en noir et blanc. Chaque couleur porte donc **trois** clés de
 * lecture : une teinte, une **forme** distincte, et un **nom français** — écrit
 * dans la réserve, et toujours donné au lecteur d'écran.
 */

import type { ShapeId } from '../anim/tokens.js';

/**
 * Géométrie des huit formes, dans un carré de 24.
 *
 * Toutes sont centrées sur (12, 12) et calibrées pour occuper une surface
 * visuelle voisine : sans ça, le triangle paraîtrait deux fois plus petit que
 * le carré et la lecture « à la forme » deviendrait une lecture « à la taille ».
 */
export const SHAPE_PATH: Record<ShapeId, string> = {
  circle: 'M22 12A10 10 0 1 1 2 12a10 10 0 0 1 20 0Z',
  square: 'M4.4 4.4h15.2v15.2H4.4Z',
  diamond: 'M12 1.4 22.6 12 12 22.6 1.4 12Z',
  triangle: 'M12 2.2 22.2 20.4H1.8Z',
  star: 'M12 1.5 14.53 8.52 21.98 8.76 16.09 13.33 18.17 20.49 12 16.3 5.83 20.49 7.91 13.33 2.02 8.76 9.47 8.52Z',
  hexagon: 'M12 1.5 21.09 6.75 21.09 17.25 12 22.5 2.91 17.25 2.91 6.75Z',
  drop: 'M12 1.8c4.2 4.6 7.6 8.1 7.6 12.2a7.6 7.6 0 0 1-15.2 0c0-4.1 3.4-7.6 7.6-12.2Z',
  cross: 'M8.9 2.2h6.2v6.7h6.7v6.2h-6.7v6.7H8.9v-6.7H2.2V8.9h6.7Z',
};
