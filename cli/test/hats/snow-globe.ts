import { HATS, type Hat } from '@token-derby/shared';

/** A hat no CLI build bundles, standing in for one added after release. */
export const SNOW_GLOBE = {
  id: 'snow_globe', name: 'Snow Globe', rarity: 'limited', width: 11, anchor_x: 23,
  rows: ['...........', '...........', '...........', '...........', '...........', '...........', '....AAA....', '...AQQQA...', '...AAAAA...', '...CCCCC...'],
  variants: [{ A: '#cfe8ff', Q: '#ffffff', C: '#6b4226' }],
  rollable: false,
} as Hat;

export function liveCatalog() {
  const hats = [...HATS, SNOW_GLOBE];
  return { byId: (id: string) => hats.find(h => h.id === id), all: () => hats };
}
