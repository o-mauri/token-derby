import { describe, it, expect } from 'vitest';
import { FACE_ROWS, FACE_COLOR } from '../src/horse-face.js';

describe('horse face art', () => {
  it('is 10 rows of 8 pixels', () => {
    expect(FACE_ROWS).toHaveLength(10);
    for (const row of FACE_ROWS) expect(row).toHaveLength(8);
  });

  it('has a colour for every painted pixel', () => {
    const used = new Set(FACE_ROWS.join('').replace(/\./g, ''));
    for (const c of used) expect(FACE_COLOR[c], c).toMatch(/^#[0-9a-f]{6}$/i);
  });
});
