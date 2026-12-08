import { TestBed } from '@angular/core/testing';
import { MediaMatcher } from '@angular/cdk/layout';
import { ACHIEVEMENTS, type AchievementRing, type Tier } from '@token-derby/shared';
import { FRAME_CLOCK, type FrameClock } from '../race/track/auto-scroll';
import { AchievementBadge } from './achievement-badge';
import { SCENES } from './scenes';

function setup(reducedMotion = false) {
  let now = 0;
  let pending: (() => void) | null = null;
  const clock: FrameClock = { now: () => now, request: (cb) => { pending = cb; return 1; }, cancel: () => { pending = null; } };
  const puts = vi.fn();
  // jsdom has no canvas; a stub context counts the paints.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => ({
    createImageData: (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: puts,
  }) as unknown as CanvasRenderingContext2D);
  TestBed.configureTestingModule({
    providers: [
      { provide: FRAME_CLOCK, useValue: clock },
      { provide: MediaMatcher, useValue: { matchMedia: () => ({ matches: reducedMotion }) } },
    ],
  });
  return {
    puts,
    pending: () => pending,
    advance: (ms: number) => { now += ms; pending?.(); },
  };
}

async function render(ring: AchievementRing, tier: Tier | undefined, locked: boolean) {
  const f = TestBed.createComponent(AchievementBadge);
  f.componentRef.setInput('scene', 'family-races');
  f.componentRef.setInput('ring', ring);
  f.componentRef.setInput('tier', tier);
  f.componentRef.setInput('locked', locked);
  await f.whenStable();
  return f;
}

describe('AchievementBadge', () => {
  afterEach(() => vi.restoreAllMocks());

  it('every registry scene key has a scene', () => {
    const keys = new Set([...ACHIEVEMENTS.map((a) => a.scene), 'question']);
    for (const key of keys) expect(SCENES[key], key).toBeTypeOf('function');
  });

  it('locked legendary paints once and schedules nothing', async () => {
    const t = setup();
    await render('tier', 'legendary', true);
    expect(t.puts).toHaveBeenCalledTimes(1);
    expect(t.pending()).toBeNull();
  });

  it('earned legendary animates and stops on destroy', async () => {
    const t = setup();
    const f = await render('tier', 'legendary', false);
    expect(t.puts).toHaveBeenCalledTimes(1);
    t.advance(50);
    expect(t.puts).toHaveBeenCalledTimes(1);
    t.advance(110);
    expect(t.puts).toHaveBeenCalledTimes(2);
    f.destroy();
    expect(t.pending()).toBeNull();
  });

  it('reduced motion keeps legendary static', async () => {
    const t = setup(true);
    await render('tier', 'legendary', false);
    expect(t.puts).toHaveBeenCalledTimes(1);
    expect(t.pending()).toBeNull();
  });

  it('non-legendary rings paint once', async () => {
    const t = setup();
    await render('tier', 'gold', false);
    expect(t.puts).toHaveBeenCalledTimes(1);
    expect(t.pending()).toBeNull();
  });
});
