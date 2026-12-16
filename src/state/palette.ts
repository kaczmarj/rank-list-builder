/**
 * From https://www.figma.com/resource-library/color-combinations/, with light and dark versions in
 * styles.css. The first is the default.
 */
export const PALETTES = [
  { id: 'retro-sunset', name: 'Retro sunset' },
  { id: 'jewel-box', name: 'Jewel box' },
  { id: 'glowing-horizon', name: 'Glowing horizon' },
  { id: 'cotton-candy', name: 'Cotton candy skies' },
  { id: 'iris-garden', name: 'Iris garden' },
  { id: 'hydrangea', name: 'Hydrangea' },
  { id: 'california-beaches', name: 'California beaches' },
  { id: 'electropop', name: 'Electropop' },
  { id: 'breakfast-tea', name: 'Breakfast tea' },
] as const;
export type Palette = (typeof PALETTES)[number]['id'];

// Separate from the session: it is a preference, so importing or resetting a list keeps it.
const KEY = 'match-helper-palette';

export function loadPalette(): Palette {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(KEY);
  } catch {
    // Storage is blocked; use the default.
  }
  return PALETTES.find(({ id }) => id === saved)?.id ?? PALETTES[0].id;
}

export function savePalette(palette: Palette) {
  try {
    localStorage.setItem(KEY, palette);
  } catch {
    // The choice then lasts until the page is closed.
  }
}
