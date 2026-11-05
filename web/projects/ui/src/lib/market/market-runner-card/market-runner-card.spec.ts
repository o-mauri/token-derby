import { TestBed } from '@angular/core/testing';
import { toPrice } from '@token-derby/shared';
import { runnerOf } from '../fixture';
import type { MarketRunner } from '../models';
import { MarketRunnerCard } from './market-runner-card';

async function render(runner: MarketRunner, extra: Record<string, unknown> = {}) {
  const f = TestBed.createComponent(MarketRunnerCard);
  f.componentRef.setInput('runner', runner);
  for (const [k, v] of Object.entries(extra)) f.componentRef.setInput(k, v);
  await f.whenStable();
  return f.nativeElement as HTMLElement;
}
const text = (el: HTMLElement, sel: string) => el.querySelector(sel)?.textContent?.trim();

describe('MarketRunnerCard', () => {
  it('shows the face, name, jockey and current place', async () => {
    const el = await render(runnerOf('h4'));
    expect(el.querySelector('td-horse-face')).not.toBeNull();
    expect(text(el, '.name')).toBe('oh, claude!');
    expect(text(el, '.sub')).toBe('Stu · currently 2nd');
  });

  it('shows the tokens banked in compact form', async () => {
    expect(text(await render(runnerOf('h1')), '.banked .v')).toBe('34.3M');
  });

  it('YES is the price and NO is 1 - YES', async () => {
    const r = runnerOf('h1');
    const el = await render(r);
    expect(text(el, '.yes .v')).toBe(toPrice(r.price).toFixed(2));
    expect(text(el, '.no .v')).toBe(toPrice(1 - r.price).toFixed(2));
  });

  it('says a not-joined runner has not joined, instead of a place', async () => {
    expect(text(await render(runnerOf('nj')), '.sub')).toBe('Kit · not joined');
  });

  it('marks the card in its line colour and names its division when given them', async () => {
    const el = await render(runnerOf('h1'), { colour: '#ff0000', division: 'Premier' });
    expect(el.querySelector<HTMLElement>('.silk')!.style.background).toBe('#ff0000');
    expect(text(el, '.division')).toBe('Premier');
  });

  it('lights up when active', async () => {
    const el = await render(runnerOf('h1'), { active: true });
    expect(el.classList.contains('active')).toBe(true);
  });
});
