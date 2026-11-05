import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { toPrice } from '@token-derby/shared';
import { WIN_ROW, WIN_ROW_WITH_NOT_JOINED } from '../fixture';
import type { MarketRow } from '../models';
import { MarketRowView } from './market-row';

async function render(row: MarketRow, link: readonly unknown[] | null = null) {
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  const f = TestBed.createComponent(MarketRowView);
  f.componentRef.setInput('row', row);
  f.componentRef.setInput('link', link);
  await f.whenStable();
  return f.nativeElement as HTMLElement;
}
const texts = (el: HTMLElement, sel: string) => [...el.querySelectorAll(sel)].map((e) => e.textContent?.trim());

describe('MarketRowView', () => {
  it('shows the market name and its runner count', async () => {
    const el = await render(WIN_ROW);
    expect(el.querySelector('.name')?.textContent?.trim()).toBe('To Win');
    expect(el.querySelector('.count')?.textContent?.trim()).toBe('8 runners');
  });

  it("shows every runner's price to 2dp, best first", async () => {
    const el = await render(WIN_ROW);
    expect(texts(el, '.chip .horse')).toEqual(WIN_ROW.runners.map((r) => r.horse.name));
    expect(texts(el, '.chip .price')).toEqual(WIN_ROW.runners.map((r) => toPrice(r.price).toFixed(2)));
    expect(texts(el, '.chip .price')[0]).toMatch(/^\d\.\d\d$/);
  });

  it('marks each chip with the coat colour', async () => {
    const el = await render(WIN_ROW);
    const silk = el.querySelector<HTMLElement>('.chip .silk')!;
    expect(silk.style.background).toBe('#C8102E');
  });

  it('de-emphasises the chips outside the leading group', async () => {
    const el = await render(WIN_ROW);
    const chips = [...el.querySelectorAll('.chip')];
    expect(chips.map((c) => c.classList.contains('rest'))).toEqual(WIN_ROW.runners.map((r) => !r.lead));
    expect(chips.some((c) => c.classList.contains('rest'))).toBe(true);
  });

  it('tags a not-joined runner', async () => {
    const el = await render(WIN_ROW_WITH_NOT_JOINED);
    const nj = [...el.querySelectorAll('.chip')].find((c) => c.querySelector('.horse')?.textContent === 'Late Arrival')!;
    expect(nj.classList.contains('not-joined')).toBe(true);
    expect(nj.querySelector('.tag')?.textContent?.trim()).toBe('not joined');
  });

  it('is a link when given one, and plain otherwise', async () => {
    expect((await render(WIN_ROW, ['/market', 'acme', 'K7QX', 'win'])).querySelector('a.row')?.getAttribute('href')).toBe('/market/acme/K7QX/win');
    TestBed.resetTestingModule();
    const plain = await render(WIN_ROW);
    expect(plain.querySelector('a')).toBeNull();
    expect(plain.querySelector('div.row')).not.toBeNull();
  });
});
