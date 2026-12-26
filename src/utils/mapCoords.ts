/**
 * Converts an FF14 in-game map coordinate (e.g. X: 21.5) to a CSS percentage (0..100)
 * on a square 2048×2048 map image.
 * Formula: pct = ((val - 1) * sizeFactor) / 40.96
 * (the /100 of sizeFactor and *100 for percentage cancel out).
 */
export function gameCoordToPercent(val: number, sizeFactor: number): number {
  const sf = sizeFactor > 0 ? sizeFactor : 100;
  const pct = ((val - 1) * sf) / 40.96;
  return Math.max(0, Math.min(100, pct));
}

/**
 * Inverse of gameCoordToPercent: converts a CSS percentage (0..100)
 * back to an FF14 in-game coordinate rounded to 1 decimal place.
 */
export function percentToGameCoord(pct: number, sizeFactor: number): number {
  const sf = sizeFactor > 0 ? sizeFactor : 100;
  const coord = 1 + (pct * 40.96) / sf;
  return Math.round(coord * 10) / 10;
}

/**
 * Ordered candidate CDN URLs for an FF14 map asset path (e.g. "s1f1/00").
 * Primary: XIVAPI v2, Fallback: XIVAPI legacy JPEG.
 */
export function getMapImageUrls(path: string): string[] {
  const clean = path.trim();
  if (!clean) return [];
  const parts = clean.split('/');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return [`https://v2.xivapi.com/api/asset/map/${clean}`];
  }
  const [folder, sub] = parts;
  return [
    `https://v2.xivapi.com/api/asset/map/${folder}/${sub}`,
    `https://xivapi.com/m/${folder}/${folder}.${sub}.jpg`,
  ];
}
