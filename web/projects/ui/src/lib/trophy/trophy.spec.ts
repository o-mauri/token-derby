import { TestBed } from '@angular/core/testing';
import { TrophyIcon } from './trophy';

describe('TrophyIcon', () => {
  afterEach(() => vi.restoreAllMocks());

  it('sizes itself to the sprite times its scale and paints once', async () => {
    const puts = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => ({
      createImageData: (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
      putImageData: puts,
    }) as unknown as CanvasRenderingContext2D);
    const f = TestBed.createComponent(TrophyIcon);
    f.componentRef.setInput('kind', 'season');
    f.componentRef.setInput('tier', 2);
    f.componentRef.setInput('scale', 2);
    await f.whenStable();
    const el = f.nativeElement as HTMLElement;
    expect([el.style.width, el.style.height]).toEqual(['60px', '66px']);
    expect(el.querySelector('canvas')!.width).toBe(30);
    expect(puts).toHaveBeenCalledTimes(1);
  });
});
