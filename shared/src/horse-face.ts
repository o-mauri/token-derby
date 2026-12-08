// Small pixel horse head, cropped from the race sprite (cols 24-31, rows 2-7): the site's logo mark.
// The one source of the art; the site header and logos/gen-logo.mjs both read it.
export const FACE_ROWS: readonly string[] = [
  '..MMM...',
  '..MMM...',
  '.MBBEBB.',
  '.MBBEBB.',
  'MBBBBBBB',
  'MBBBBBBB',
  'MBBB....',
  'MBBB....',
  'BB......',
  'BB......',
];

// Brown face, cream mane (pops against black), dark eye.
export const FACE_COLOR: Readonly<Record<string, string>> = {
  B: '#8B4513',
  M: '#f5e9d3',
  E: '#000000',
};
