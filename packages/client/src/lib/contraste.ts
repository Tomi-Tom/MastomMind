/**
 * Le contraste WCAG, en trois fonctions.
 *
 * Il existe ici parce que la direction artistique fait une promesse vérifiable
 * — « l'ambre sur l'acier passe, l'ambre sur la bakélite ne passe pas » — et
 * qu'une promesse vérifiable sans test finit toujours par être fausse. La
 * conséquence est écrite en tête de `styles.css` : l'ambre ne se pose jamais
 * en texte sur la bakélite, toujours sur l'acier ou sur une plaque de chrome.
 *
 * La formule est celle de WCAG 2.1, sans arrondi intermédiaire.
 */

/** Luminance relative d'une composante sRGB 0-255. */
function canal(c: number): number {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

/** Luminance relative d'une couleur `#rrggbb` ou `#rgb`. */
export function luminance(hex: string): number {
  const brut = hex.replace('#', '').trim();
  const plein =
    brut.length === 3
      ? brut
          .split('')
          .map((c) => c + c)
          .join('')
      : brut;
  const n = Number.parseInt(plein, 16);
  if (!Number.isFinite(n) || plein.length !== 6) {
    throw new Error(`Couleur hexadécimale attendue, reçu « ${hex} »`);
  }
  const r = canal((n >> 16) & 0xff);
  const g = canal((n >> 8) & 0xff);
  const b = canal(n & 0xff);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Ratio de contraste entre deux couleurs hexadécimales. Toujours ≥ 1. */
export function ratioContraste(a: string, b: string): number {
  const [clair, sombre] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (clair + 0.05) / (sombre + 0.05);
}
