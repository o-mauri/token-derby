import { TestBed } from '@angular/core/testing';
import type { Trophy } from '@token-derby/shared';
import { RESIZE_OBSERVER } from '../layout/resize-observer';
import { SAMPLE_CABINET } from './fixtures';
import { TrophyCabinet } from './trophy-cabinet';

/** A ResizeObserver stand-in the test can fire with a width. */
class FakeObserver {
  static last: FakeObserver | null = null;
  constructor(private readonly cb: ResizeObserverCallback) { FakeObserver.last = this; }
  observe(): void {}
  disconnect(): void {}
  fire(width: number): void { this.cb([{ contentRect: { width } } as ResizeObserverEntry], this as unknown as ResizeObserver); }
}

// Season sprites are 30px wide, so at scale 3 each slot is 90 + 14; 20px of plank padding.
const widthFor = (slots: number, slot: number) => 20 + slots * slot - 14;

async function render(trophies: readonly Trophy[], width = widthFor(5, 104)) {
  TestBed.configureTestingModule({ providers: [{ provide: RESIZE_OBSERVER, useValue: FakeObserver }] });
  const f = TestBed.createComponent(TrophyCabinet);
  f.componentRef.setInput('trophies', trophies);
  await f.whenStable();
  FakeObserver.last?.fire(width);
  await f.whenStable();
  return { f, el: f.nativeElement as HTMLElement };
}
const text = (el: Element | null | undefined) => el?.textContent?.replace(/\s+/g, ' ').trim();
const shelf = (el: HTMLElement, kind: string) => el.querySelector(`.shelf.${kind}`)!;
const tipText = () => [...document.querySelectorAll('.tip > *')].map((n) => text(n));
const pointer = (type: string, pointerType: string) => {
  const e = new Event(type, { bubbles: true });
  Object.defineProperty(e, 'pointerType', { value: pointerType });
  return e;
};

describe('TrophyCabinet', () => {
  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => null);
  });
  afterEach(() => vi.restoreAllMocks());

  it('labels the three shelves', async () => {
    const { el } = await render(SAMPLE_CABINET);
    expect([...el.querySelectorAll('h2')].map(text)).toEqual(['Season titles', 'Race wins', 'Division wins']);
  });

  it('hides empty shelves', async () => {
    const { el } = await render(SAMPLE_CABINET.filter((t) => t.kind === 'race'));
    expect([...el.querySelectorAll('h2')].map(text)).toEqual(['Race wins']);
  });

  it('renders nothing for an empty cabinet', async () => {
    const { el } = await render([]);
    expect(el.querySelector('section')).toBeNull();
  });

  it('sorts a shelf best tier first', async () => {
    const { el } = await render(SAMPLE_CABINET);
    const titles = [...shelf(el, 'season').querySelectorAll('.item')].map((i) => i.getAttribute('aria-label')!.split(',')[0]);
    expect(titles).toEqual(['Division 1 Champion', 'Division 2 Champion', 'Division 3 Champion']);
    const divs = [...shelf(el, 'division').querySelectorAll('.item')].map((i) => i.getAttribute('aria-label')!.split(',')[0]);
    expect(divs.slice(0, 3)).toEqual(['Division 1 Race Win', 'Division 1 Race Win', 'Division 1 Race Win']);
  });

  it('fills rows to the width, each on its own plank, two rows then +N more', async () => {
    // Race sprites are 21px wide: slots of 63 + 14.
    const { f, el } = await render(SAMPLE_CABINET, widthFor(6, 77));
    const races = shelf(el, 'race');
    expect([...races.querySelectorAll('.plank')].map((p) => p.querySelectorAll('.item').length)).toEqual([6, 6]);
    expect(text(races.querySelector('.more'))).toBe('+26 more');
    expect(races.querySelector<HTMLElement>('.item')!.style.width).toBe('63px');

    races.querySelector<HTMLButtonElement>('.more')!.click();
    await f.whenStable();
    expect(races.querySelectorAll('.plank')).toHaveLength(7);
    expect(races.querySelectorAll('.item')).toHaveLength(38);
    expect(text(races.querySelector('.more'))).toBe('Show less');
    expect(races.querySelector('.more')!.getAttribute('aria-expanded')).toBe('true');

    races.querySelector<HTMLButtonElement>('.more')!.click();
    await f.whenStable();
    expect(races.querySelectorAll('.plank')).toHaveLength(2);
  });

  it('re-chunks when the width changes', async () => {
    const { f, el } = await render(SAMPLE_CABINET, widthFor(6, 77));
    FakeObserver.last!.fire(widthFor(3, 77));
    await f.whenStable();
    const races = shelf(el, 'race');
    expect([...races.querySelectorAll('.plank')].map((p) => p.querySelectorAll('.item').length)).toEqual([3, 3]);
    expect(text(races.querySelector('.more'))).toBe('+32 more');
  });

  it('has no toggle when a shelf fits in two rows', async () => {
    const { el } = await render(SAMPLE_CABINET);
    expect(shelf(el, 'season').querySelector('.more')).toBeNull();
    expect(shelf(el, 'season').querySelectorAll('.plank')).toHaveLength(1);
  });

  describe('tooltip', () => {
    it('shows on mouse hover and hides on leave', async () => {
      const { f, el } = await render(SAMPLE_CABINET);
      const item = shelf(el, 'season').querySelector('.item')!;
      item.dispatchEvent(pointer('pointerenter', 'mouse'));
      await f.whenStable();
      expect(tipText()).toEqual(['Division 1 Champion', 'Premier · Season 6', 'Thunderbolt', '14 Nov 2026']);
      item.dispatchEvent(pointer('pointerleave', 'mouse'));
      await f.whenStable();
      expect(document.querySelector('.tip')).toBeNull();
    });

    it('shows on keyboard focus and hides on blur', async () => {
      const { f, el } = await render(SAMPLE_CABINET);
      const item = shelf(el, 'race').querySelector<HTMLElement>('.item')!;
      item.focus();
      await f.whenStable();
      expect(tipText()).toEqual(['Race Winner', 'Season 6 · Round 10', 'Thunderbolt', '28 Nov 2026']);
      item.blur();
      await f.whenStable();
      expect(document.querySelector('.tip')).toBeNull();
    });

    it('hides on Escape while the trophy stays focused', async () => {
      const { f, el } = await render(SAMPLE_CABINET);
      const item = shelf(el, 'race').querySelector<HTMLElement>('.item')!;
      item.focus();
      await f.whenStable();
      expect(document.querySelector('.tip')).not.toBeNull();
      item.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await f.whenStable();
      expect(document.querySelector('.tip')).toBeNull();
    });

    it('a tap toggles it, and a tap elsewhere hides it', async () => {
      const { f, el } = await render(SAMPLE_CABINET);
      const item = shelf(el, 'division').querySelector('.item')!;
      item.dispatchEvent(pointer('pointerup', 'touch'));
      await f.whenStable();
      expect(tipText()[0]).toBe('Division 1 Race Win');
      expect(tipText()[1]).toMatch(/^Premier · Season \d · Round \d+$/);
      item.dispatchEvent(pointer('pointerup', 'touch'));
      await f.whenStable();
      expect(document.querySelector('.tip')).toBeNull();

      item.dispatchEvent(pointer('pointerup', 'touch'));
      await f.whenStable();
      item.dispatchEvent(pointer('pointerdown', 'touch'));
      await f.whenStable();
      expect(document.querySelector('.tip')).not.toBeNull();
      el.querySelector('h2')!.dispatchEvent(pointer('pointerdown', 'touch'));
      await f.whenStable();
      expect(document.querySelector('.tip')).toBeNull();
    });

    it('ignores mouse pointerup and mouse presses elsewhere', async () => {
      const { f, el } = await render(SAMPLE_CABINET);
      const item = shelf(el, 'season').querySelector('.item')!;
      item.dispatchEvent(pointer('pointerup', 'mouse'));
      await f.whenStable();
      expect(document.querySelector('.tip')).toBeNull();
      item.dispatchEvent(pointer('pointerenter', 'mouse'));
      el.querySelector('h2')!.dispatchEvent(pointer('pointerdown', 'mouse'));
      await f.whenStable();
      expect(document.querySelector('.tip')).not.toBeNull();
    });
  });
});
