import { paintTrophy, spritePixels, trophySprite, type TrophySprite } from './sprites';

// Sizes of the art reference's sprites after cropping.
const SIZES: Record<TrophySprite, [number, number]> = {
  season1: [30, 36], season2: [30, 33], season3: [30, 27], race: [21, 27], div1: [23, 23], div2: [21, 25], div3: [19, 18],
};

describe('trophy sprites', () => {
  afterEach(() => vi.restoreAllMocks());

  it('maps kind and tier onto the seven designs', () => {
    expect(trophySprite('season', 1)).toBe('season1');
    expect(trophySprite('season', 3)).toBe('season3');
    expect(trophySprite('race', 1)).toBe('race');
    expect(trophySprite('race', 3)).toBe('race');
    expect(trophySprite('division', 2)).toBe('div2');
  });

  it('draws every design at the art reference size, cropped to its top pixel', () => {
    for (const [key, [w, h]] of Object.entries(SIZES) as [TrophySprite, [number, number]][]) {
      const s = spritePixels(key);
      expect([s.w, s.h], key).toEqual([w, h]);
      expect(s.px).toHaveLength(w * h);
      expect(s.px.slice(0, w).some(Boolean), key).toBe(true);
    }
  });

  it('ends every design on its base, so each one stands on the shelf', () => {
    for (const key of Object.keys(SIZES) as TrophySprite[]) {
      const s = spritePixels(key);
      expect(s.px.slice((s.h - 1) * s.w).some(Boolean), key).toBe(true);
    }
  });

  it('keeps the art palette: a gold statue on a marble plinth, a gold horseshoe on stone', () => {
    const s1 = spritePixels('season1');
    expect(s1.px).toContain('#ffd34d');
    expect(s1.px).toContain('#3a3a44');
    expect(s1.px).toContain('#5a3c00');
    const race = spritePixels('race');
    expect(race.px).toContain('#e0ddd5');
    expect(race.px).not.toContain('#3a3a44');
  });

  it('paints the sprite one canvas pixel per art pixel', () => {
    const put = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => ({
      createImageData: (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
      putImageData: put,
    }) as unknown as CanvasRenderingContext2D);
    const canvas = document.createElement('canvas');
    paintTrophy(canvas, 'division', 3);
    expect([canvas.width, canvas.height]).toEqual([19, 18]);
    const img = put.mock.calls[0]![0] as ImageData;
    const { px } = spritePixels('div3');
    const i = px.findIndex(Boolean);
    expect([...img.data.slice(i * 4, i * 4 + 4)]).toEqual([parseInt(px[i]!.slice(1, 3), 16), parseInt(px[i]!.slice(3, 5), 16), parseInt(px[i]!.slice(5, 7), 16), 255]);
    expect(img.data[3]).toBe(0);
  });
});
