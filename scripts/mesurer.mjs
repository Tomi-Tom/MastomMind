#!/usr/bin/env node
// MastomMind/scripts/mesurer.mjs
/**
 * Sonde Playwright de MastomMind : joue jusqu'à l'écran de duel avec un
 * robot en face (un seul contexte suffit — l'hôte affronte un siège robot),
 * puis mesure une propriété précise selon `--sonde`.
 *
 * `chevauchement` est exportée séparément : c'est la seule partie qui se
 * teste sans navigateur (voir `mesurer.test.mjs`), le reste a besoin d'un
 * vrai moteur de rendu pour que `getBoundingClientRect` veuille dire
 * quelque chose (jsdom ne calcule aucune mise en page réelle).
 *
 *   node scripts/mesurer.mjs http://localhost:5175 --sonde bandeau-score
 *   node scripts/mesurer.mjs http://localhost:5175 --sonde bouton-lancer
 *   node scripts/mesurer.mjs http://localhost:5175 --sonde paysage-grille --viewport 844x390
 */
import { chromium } from 'playwright';

/** Aire de recouvrement de deux rectangles `{ top, bottom, left, right }`. */
export function chevauchement(a, b) {
  const largeur = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
  const hauteur = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
  return largeur * hauteur;
}

/** Ouvre une table, pose un robot en face, lance le match. Un seul contexte. */
async function ouvrirDuel(page) {
  await page.getByPlaceholder('Jean-Mi').fill('Testeur');
  await page.getByRole('button', { name: 'Ouvrir la table' }).click();
  await page.getByRole('button', { name: '+ Robot' }).click();
  await page.getByRole('button', { name: 'Lancer le match' }).click();
  await page.waitForSelector('text=Manche 1', { timeout: 10_000 });
}

const SONDES = {
  async 'bandeau-score'(page) {
    await ouvrirDuel(page);
    // On force une annonce (le robot compose vite) puis on mesure les deux
    // rectangles au moment où l'annonce est affichée.
    await page.waitForTimeout(1_500);
    const bandeau = await page.locator('[role=status]').first().boundingBox();
    const tableau = await page.locator('.mm-glass').first().boundingBox();
    if (!bandeau || !tableau) throw new Error('bandeau ou tableau introuvable');
    const aire = chevauchement(
      { top: bandeau.y, bottom: bandeau.y + bandeau.height, left: bandeau.x, right: bandeau.x + bandeau.width },
      { top: tableau.y, bottom: tableau.y + tableau.height, left: tableau.x, right: tableau.x + tableau.width },
    );
    return { aire, ok: aire === 0 };
  },

  async 'bouton-lancer'(page) {
    await page.getByPlaceholder('Jean-Mi').fill('Testeur');
    await page.getByRole('button', { name: 'Ouvrir la table' }).click();
    await page.getByRole('button', { name: '+ Robot' }).click();
    const bouton = page.getByRole('button', { name: 'Lancer le match' });
    const box = await bouton.boundingBox();
    const hauteur = page.viewportSize().height;
    const visible = box !== null && box.y >= 0 && box.y + box.height <= hauteur;
    return { top: box?.y ?? null, hauteurFenetre: hauteur, ok: visible };
  },

  async 'paysage-grille'(page) {
    await ouvrirDuel(page);
    const grille = page.locator('.mm-defile').first();
    const box = await grille.boundingBox();
    return { hauteur: box?.height ?? 0, ok: (box?.height ?? 0) >= 4 * 32 };
  },
};

function parseViewport(arg) {
  const [width, height] = arg.split('x').map(Number);
  return { width, height };
}

async function main() {
  const args = process.argv.slice(2);
  const url = args[0];
  const sondeIndex = args.indexOf('--sonde');
  const sonde = sondeIndex >= 0 ? args[sondeIndex + 1] : 'bandeau-score';
  const viewportIndex = args.indexOf('--viewport');
  const viewport = viewportIndex >= 0 ? parseViewport(args[viewportIndex + 1]) : { width: 1280, height: 800 };
  if (!url || !SONDES[sonde]) {
    console.error(`usage : node scripts/mesurer.mjs <url> --sonde <${Object.keys(SONDES).join('|')}> [--viewport LxH]`);
    process.exit(1);
  }
  const navigateur = await chromium.launch();
  const page = await navigateur.newPage({ viewport });
  await page.goto(url, { waitUntil: 'networkidle' });
  const resultat = await SONDES[sonde](page);
  console.log(JSON.stringify(resultat, null, 2));
  await navigateur.close();
  process.exit(resultat.ok ? 0 : 1);
}

// Ne s'exécute que si le fichier est lancé directement (`node
// scripts/mesurer.mjs …`) — pas quand `mesurer.test.mjs` importe
// `chevauchement`, qui ne doit pas déclencher un lancement de Chromium.
if (import.meta.url === `file://${process.argv[1]}`) main();
