/**
 * Les matières du Train de nuit, peintes ici, au canvas.
 *
 * Aucune image téléchargée, aucune image générée : du bruit tuilable, des
 * dégradés et quelques tracés. Tout est calculé **une fois** par page, puis
 * gardé : la nappe du salon est celle de la partie, au pixel près.
 *
 * La lumière est cuite dans la peinture. La maquette posait la flaque de
 * soleil et le couchant en `mix-blend-mode` plein écran : beau, mais repeint
 * à chaque image dès que quelque chose bouge au-dessus — c'est ce qui la
 * faisait tomber à 25-33 i/s en rendu logiciel. Ici, le canvas fait le
 * `screen` et le `multiply` une seule fois, et la page n'affiche qu'une image.
 */

/* ------------------------------------------------------------------ */
/* Bruit tuilable                                                      */
/* ------------------------------------------------------------------ */

const P = (() => {
  const p: number[] = [];
  for (let i = 0; i < 256; i += 1) p[i] = i;
  let s = 1337;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 255; i > 0; i -= 1) {
    const j = Math.floor(r() * (i + 1));
    const a = p[i] ?? 0;
    p[i] = p[j] ?? 0;
    p[j] = a;
  }
  const t = new Uint8Array(512);
  for (let i = 0; i < 512; i += 1) t[i] = p[i & 255] ?? 0;
  return t;
})();

const h2 = (x: number, y: number) => (P[((P[x & 255] ?? 0) + y) & 511] ?? 0) / 255;
const lisse = (t: number) => t * t * (3 - 2 * t);

function vbruit(x: number, y: number, px: number, py: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const x0 = ((xi % px) + px) % px;
  const y0 = ((yi % py) + py) % py;
  const x1 = (x0 + 1) % px;
  const y1 = (y0 + 1) % py;
  const u = lisse(xf);
  const v = lisse(yf);
  const a = h2(x0, y0);
  const b = h2(x1, y0);
  const c = h2(x0, y1);
  const d = h2(x1, y1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbm(x: number, y: number, oct: number, px: number, py: number): number {
  let s = 0;
  let a = 0.5;
  let f = 1;
  let n = 0;
  for (let o = 0; o < oct; o += 1) {
    s += a * vbruit(x * f, y * f, Math.max(1, px * f), Math.max(1, py * f));
    n += a;
    a *= 0.5;
    f *= 2;
  }
  return s / n;
}

type Rgba = readonly [number, number, number, number?];

function toile(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] | null {
  if (typeof document === 'undefined') return null;
  // jsdom n'a pas de canvas et le dit bruyamment : on ne lui demande rien.
  if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)) return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const x = c.getContext('2d');
  return x === null ? null : [c, x];
}

function champ(w: number, h: number, f: (i: number, j: number) => Rgba): HTMLCanvasElement | null {
  const t = toile(w, h);
  if (t === null) return null;
  const [c, x] = t;
  const im = x.createImageData(w, h);
  const d = im.data;
  for (let j = 0; j < h; j += 1) {
    for (let i = 0; i < w; i += 1) {
      const o = (j * w + i) * 4;
      const v = f(i, j);
      d[o] = v[0];
      d[o + 1] = v[1];
      d[o + 2] = v[2];
      d[o + 3] = v[3] ?? 255;
    }
  }
  x.putImageData(im, 0, 0);
  return c;
}

function dessin(
  w: number,
  h: number,
  fn: (x: CanvasRenderingContext2D, w: number, h: number) => void,
): HTMLCanvasElement | null {
  const t = toile(w, h);
  if (t === null) return null;
  fn(t[1], w, h);
  return t[0];
}

function url(c: HTMLCanvasElement | null, webp = false): string {
  if (c === null) return 'none';
  try {
    return `url(${c.toDataURL(webp ? 'image/webp' : 'image/png', webp ? 0.82 : undefined)})`;
  } catch {
    return 'none';
  }
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

function poser(vars: Record<string, string>): void {
  const racine = document.documentElement.style;
  for (const [k, v] of Object.entries(vars)) racine.setProperty(k, v);
}

/* ------------------------------------------------------------------ */
/* Le hall de gare                                                     */
/* ------------------------------------------------------------------ */

let hallFait = false;

/** La verrière au crépuscule, le mur du hall, le carton du billet. */
export function texturesHall(): void {
  if (hallFait || typeof document === 'undefined') return;
  hallFait = true;
  const verriere = dessin(300, 800, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#5d6f93');
    g.addColorStop(0.6, '#d9935a');
    g.addColorStop(1, '#f3bf78');
    x.fillStyle = g;
    x.fillRect(0, 0, w, h);
    const nuages = champ(w >> 2, h >> 2, (i, j) => [255, 255, 255, Math.round(fbm(i / 9, j / 9, 3, 44, 35) * 60)]);
    if (nuages) {
      x.imageSmoothingEnabled = true;
      x.drawImage(nuages, 0, 0, w, h);
    }
    x.strokeStyle = '#1a2028';
    x.lineWidth = 5;
    for (let i = 0; i < w; i += 65) {
      x.beginPath();
      x.moveTo(i, 0);
      x.lineTo(i, h);
      x.stroke();
    }
    for (let j = 0; j < h; j += 80) {
      x.lineWidth = (j / 80) % 4 === 0 ? 10 : 4;
      x.beginPath();
      x.moveTo(0, j);
      x.lineTo(w, j);
      x.stroke();
    }
    x.fillStyle = 'rgba(30,40,55,.30)';
    for (const [a, b] of [
      [2, 3],
      [5, 7],
      [3, 9],
      [6, 2],
    ] as const) {
      x.fillRect(a * 65, b * 80, 65, 80);
    }
  });
  // Le mur : une ombre de plâtre, posée en transparence normale plutôt qu'en
  // `multiply` plein écran.
  const mur = champ(128, 128, (i, j) => {
    const n = fbm(i / 16, j / 16, 3, 8, 8);
    return [10, 12, 16, Math.round((1 - n) * 70)];
  });
  const carton = champ(128, 64, (i, j) => {
    const v = 225 + fbm(i / 6, j / 6, 3, 21, 11) * 22;
    return [v, v - 12, v - 38];
  });
  poser({
    '--tx-verriere': url(verriere, true),
    '--tx-mur': url(mur),
    '--tx-carton': url(carton, true),
  });
}

/* ------------------------------------------------------------------ */
/* Le wagon-restaurant                                                 */
/* ------------------------------------------------------------------ */

let wagonFait = false;

/** Bakélite, collines, poteaux de caténaire, rideau, et le quai du salon. */
export function texturesWagon(): void {
  if (wagonFait || typeof document === 'undefined') return;
  wagonFait = true;
  const bakelite = champ(256, 256, (i, j) => {
    const n = fbm(i / 40 + fbm(i / 30, j / 30, 3, 8, 8) * 2, j / 90, 4, 7, 3);
    const t = Math.pow(n, 1.6);
    return [mix(66, 108, t), mix(39, 66, t), mix(28, 46, t)];
  });
  const loin = dessin(1600, 290, (x, w, h) => {
    x.fillStyle = '#6d6283';
    x.beginPath();
    x.moveTo(0, h);
    for (let i = 0; i <= w; i += 8) {
      x.lineTo(i, 190 - 34 * Math.sin((i / 1600) * Math.PI * 6) - 22 * fbm(i / 60, 0, 3, Math.floor(1600 / 60), 1));
    }
    x.lineTo(w, h);
    x.fill();
  });
  const pres = dessin(1400, 290, (x, w, h) => {
    x.fillStyle = '#3b3248';
    x.beginPath();
    x.moveTo(0, h);
    for (let i = 0; i <= w; i += 6) {
      x.lineTo(i, 232 - 18 * Math.sin((i / 1400) * Math.PI * 4) - 26 * fbm(i / 40, 3, 3, 35, 1));
    }
    x.lineTo(w, h);
    x.fill();
    for (let k = 0; k < 26; k += 1) {
      const cx = (k * 53 + ((k * 97) % 41)) % w;
      const r = 10 + ((k * 37) % 18);
      const cy = 226 - ((k * 13) % 22);
      x.beginPath();
      x.arc(cx, cy, r, 0, 7);
      x.arc(cx + r * 0.8, cy + 4, r * 0.7, 0, 7);
      x.fill();
    }
  });
  const poteaux = dessin(1200, 290, (x, w, h) => {
    x.fillStyle = '#211b25';
    x.fillRect(220, 40, 10, h);
    x.fillRect(180, 62, 90, 6);
    x.fillRect(820, 40, 10, h);
    x.fillRect(780, 62, 90, 6);
    x.strokeStyle = 'rgba(33,27,37,.85)';
    x.lineWidth = 1.5;
    x.beginPath();
    x.moveTo(0, 70);
    x.quadraticCurveTo(525, 96, 1200, 70);
    x.stroke();
    x.beginPath();
    x.moveTo(0, 80);
    x.quadraticCurveTo(525, 104, 1200, 80);
    x.stroke();
    x.fillStyle = '#2a2230';
    x.fillRect(0, 272, w, 18);
  });
  const rideau = dessin(170, 330, (x, w, h) => {
    for (let i = 0; i < w; i += 1) {
      const v = Math.sin(i / 9) * 0.5 + 0.5;
      x.fillStyle = `rgb(${String(Math.round(110 + v * 40))},${String(Math.round(46 + v * 20))},${String(Math.round(38 + v * 14))})`;
      x.fillRect(i, 0, 1, h);
    }
    x.fillStyle = 'rgba(0,0,0,.18)';
    x.fillRect(0, h - 26, w, 26);
  });
  // Les ombres des poteaux sur la nappe : des bandes obliques, dont le fondu
  // vertical est cuit dans l'image. Le calque glisse en `transform`, sans
  // masque ni mélange : il ne se repeint jamais.
  const ombres = dessin(1200, 600, (x, w, h) => {
    const fondu = x.createLinearGradient(0, 0, 0, h);
    fondu.addColorStop(0, 'rgba(70,40,50,.30)');
    fondu.addColorStop(0.7, 'rgba(70,40,50,.12)');
    fondu.addColorStop(1, 'rgba(70,40,50,0)');
    x.fillStyle = fondu;
    const pente = Math.tan((14 * Math.PI) / 180);
    for (const debut of [390, 990]) {
      for (const decal of [-1200, 0, 1200]) {
        const x0 = debut + decal;
        x.beginPath();
        x.moveTo(x0, 0);
        x.lineTo(x0 + 40, 0);
        x.lineTo(x0 + 40 + h * pente, h);
        x.lineTo(x0 + h * pente, h);
        x.closePath();
        x.fill();
      }
    }
  });
  poser({
    '--tx-bakelite': url(bakelite, true),
    '--tx-collines-loin': url(loin),
    '--tx-collines': url(pres),
    '--tx-poteaux': url(poteaux),
    '--tx-rideau': url(rideau),
    '--tx-ombres': url(ombres),
    '--tx-quai': url(peindreQuai(), true),
  });
}

/** Le quai de la gare de l'Est, vu du wagon arrêté : c'est la fenêtre du salon. */
function peindreQuai(): HTMLCanvasElement | null {
  return dessin(1780, 260, (x, w, h) => {
    const ciel = x.createLinearGradient(0, 0, 0, h);
    ciel.addColorStop(0, '#3c4a68');
    ciel.addColorStop(0.55, '#8c7690');
    ciel.addColorStop(0.85, '#e39a5c');
    ciel.addColorStop(1, '#c98d55');
    x.fillStyle = ciel;
    x.fillRect(0, 0, w, h);
    // La halle : des arcs de fer, en contre-jour.
    x.strokeStyle = '#1d1f27';
    x.lineWidth = 6;
    for (let i = -200; i < w + 200; i += 420) {
      x.beginPath();
      x.arc(i + 210, 260, 260, Math.PI * 1.05, Math.PI * 1.95);
      x.stroke();
    }
    x.lineWidth = 2;
    for (let i = 0; i < w; i += 70) {
      x.beginPath();
      x.moveTo(i, 0);
      x.lineTo(i + 30, 70);
      x.stroke();
    }
    // Le quai, ses piliers et ses lampes.
    x.fillStyle = '#23252c';
    x.fillRect(0, 196, w, 64);
    x.fillStyle = '#3a3d46';
    x.fillRect(0, 192, w, 6);
    for (let i = 120; i < w; i += 300) {
      x.fillStyle = '#1b1d23';
      x.fillRect(i, 40, 14, 160);
      x.fillRect(i - 18, 40, 50, 8);
      const halo = x.createRadialGradient(i + 7, 70, 2, i + 7, 70, 60);
      halo.addColorStop(0, 'rgba(255,214,150,.85)');
      halo.addColorStop(0.2, 'rgba(255,200,130,.35)');
      halo.addColorStop(1, 'rgba(255,200,130,0)');
      x.fillStyle = halo;
      x.fillRect(i - 60, 10, 134, 120);
      x.fillStyle = '#ffe2a8';
      x.beginPath();
      x.arc(i + 7, 70, 6, 0, 7);
      x.fill();
    }
    // Le petit tableau des départs, au loin, et quelques voyageurs.
    x.fillStyle = '#121315';
    x.fillRect(820, 92, 150, 54);
    x.fillStyle = '#e8c37c';
    for (let r = 0; r < 3; r += 1) {
      for (let c = 0; c < 12; c += 1) {
        if ((r * 7 + c * 3) % 5 !== 0) x.fillRect(828 + c * 11.5, 100 + r * 15, 8, 9);
      }
    }
    x.fillStyle = '#16171c';
    for (const [px, ph] of [
      [300, 58],
      [560, 52],
      [1180, 60],
      [1420, 50],
      [1450, 56],
    ] as const) {
      x.beginPath();
      x.arc(px, 196 - ph, 8, 0, 7);
      x.fill();
      x.fillRect(px - 9, 196 - ph + 6, 18, ph - 6);
    }
  });
}

/* ------------------------------------------------------------------ */
/* La nappe, avec sa lumière                                           */
/* ------------------------------------------------------------------ */

let nappe: HTMLCanvasElement | null = null;

/** Hauteur de la nappe peinte (du bord de la fenêtre au bas de la scène). */
export const NAPPE_H = 858;

/**
 * La nappe blanche au couchant : lin, plis de repassage, monogramme, flaque de
 * soleil, ombre portée du bord de fenêtre et halo de la lampe de table.
 *
 * Peinte une fois, gardée pour toute la page : le salon et la partie la
 * recopient sans rien recalculer.
 */
export function toileNappe(): HTMLCanvasElement | null {
  if (nappe !== null) return nappe;
  const lin = champ(256, 256, (i, j) => {
    const n = fbm(i / 16, j / 16, 3, 16, 16);
    const f = (i % 3 === 0 ? -5 : 0) + (j % 3 === 0 ? -4 : 0);
    const v = 236 + n * 14 + f;
    return [v, v - 2, v - 9];
  });
  nappe = dessin(1920, NAPPE_H, (x, w, h) => {
    x.fillStyle = '#efeadf';
    x.fillRect(0, 0, w, h);
    if (lin) {
      const motif = x.createPattern(lin, 'repeat');
      if (motif) {
        x.fillStyle = motif;
        x.fillRect(0, 0, w, h);
      }
    }
    x.strokeStyle = 'rgba(150,140,120,.10)';
    x.lineWidth = 1;
    for (let k = 0; k < w; k += 32) {
      x.beginPath();
      x.moveTo(k, 0);
      x.lineTo(k, h);
      x.stroke();
    }
    // Les deux plis de repassage, et l'ourlet brodé.
    const g = x.createLinearGradient(940, 0, 1000, 0);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.48, 'rgba(90,70,40,.10)');
    g.addColorStop(0.52, 'rgba(255,255,255,.35)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g;
    x.fillRect(940, 0, 60, h);
    const g2 = x.createLinearGradient(0, 470, 0, 520);
    g2.addColorStop(0, 'rgba(0,0,0,0)');
    g2.addColorStop(0.48, 'rgba(90,70,40,.09)');
    g2.addColorStop(0.52, 'rgba(255,255,255,.3)');
    g2.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g2;
    x.fillRect(0, 470, w, 50);
    x.font = '600 34px "Antonio", sans-serif';
    x.fillStyle = 'rgba(120,110,95,.18)';
    x.textAlign = 'center';
    x.fillText('M  M', 960, h - 30);
    x.strokeStyle = 'rgba(120,110,95,.15)';
    x.lineWidth = 3;
    x.strokeRect(36, 30, w - 72, h - 60);
    x.lineWidth = 1;
    x.strokeRect(46, 40, w - 92, h - 80);

    // La flaque de soleil par la vitre, cuite en `screen`.
    x.save();
    x.globalCompositeOperation = 'screen';
    const flaque = x.createLinearGradient(0, 0, 0, 600);
    flaque.addColorStop(0, 'rgba(255,170,80,.41)');
    flaque.addColorStop(0.55, 'rgba(255,160,70,.19)');
    flaque.addColorStop(1, 'rgba(255,160,70,0)');
    x.fillStyle = flaque;
    x.beginPath();
    x.moveTo(150 + 1620 * 0.04, 0);
    x.lineTo(150 + 1620 * 0.96, 0);
    x.lineTo(1770, 600);
    x.lineTo(150, 600);
    x.closePath();
    x.fill();
    x.restore();

    // Le couchant sur toute la nappe, cuit en `multiply`.
    x.save();
    x.globalCompositeOperation = 'multiply';
    const chaud = x.createLinearGradient(0, 0, 0, h);
    chaud.addColorStop(0, 'rgb(255,226,190)');
    chaud.addColorStop(0.45, 'rgb(246,214,186)');
    chaud.addColorStop(1, 'rgb(206,188,190)');
    x.fillStyle = chaud;
    x.fillRect(0, 0, w, h);
    const coins = x.createRadialGradient(w / 2, 0, h * 0.5, w / 2, 0, w * 0.75);
    coins.addColorStop(0, 'rgb(255,255,255)');
    coins.addColorStop(1, 'rgb(190,165,165)');
    x.fillStyle = coins;
    x.fillRect(0, 0, w, h);
    // L'ombre du bord de fenêtre sur le haut de la nappe.
    const bord = x.createLinearGradient(0, 0, 0, 40);
    bord.addColorStop(0, 'rgb(170,150,140)');
    bord.addColorStop(1, 'rgb(255,255,255)');
    x.fillStyle = bord;
    x.fillRect(0, 0, w, 40);
    x.restore();

    // Le halo chaud de la lampe de table, au centre.
    x.save();
    x.globalCompositeOperation = 'soft-light';
    const halo = x.createRadialGradient(960, 168, 0, 960, 168, 330);
    halo.addColorStop(0, 'rgba(255,214,150,.55)');
    halo.addColorStop(0.45, 'rgba(255,200,130,.18)');
    halo.addColorStop(1, 'rgba(255,200,130,0)');
    x.fillStyle = halo;
    x.fillRect(600, 0, 720, 520);
    x.restore();
  });
  return nappe;
}
