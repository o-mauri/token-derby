import { TestBed } from '@angular/core/testing';
import { MarketStatus, type MarketStatusState } from './market-status';

async function render(state: MarketStatusState) {
  const f = TestBed.createComponent(MarketStatus);
  f.componentRef.setInput('state', state);
  await f.whenStable();
  return f.nativeElement as HTMLElement;
}
const text = (el: HTMLElement, sel: string) => el.querySelector(sel)?.textContent?.trim().replace(/\s+/g, ' ');

describe('MarketStatus', () => {
  it('names the race, says why the market is not open, and counts down to it', async () => {
    const el = await render({ kind: 'not-open', raceName: 'Acme League Round 5', anchor: { atMs: Date.now(), timeLeftSeconds: 743 } });
    expect(text(el, '.title')).toBe('Acme League Round 5');
    expect(text(el, '.why')).toContain('opens once the race has been running');
    expect(text(el, '.opens')).toBe('MARKET OPENS IN');
    expect(el.querySelector('td-countdown')).not.toBeNull();
  });

  it('says a finished race has no price history', async () => {
    const el = await render({ kind: 'no-history', raceName: 'Acme League Round 3' });
    expect(text(el, '.title')).toBe('Acme League Round 3 has finished');
    expect(text(el, '.why')).toBe('No price history for this race. It finished before the market opened, or its history has expired.');
  });

  it('says the organisation has no races', async () => {
    const el = await render({ kind: 'no-races' });
    expect(text(el, '.title')).toBe('No races yet');
    expect(text(el, '.why')).toContain('first race');
  });

  it('says the market failed to load and is retrying', async () => {
    const el = await render({ kind: 'error' });
    expect(text(el, '.title')).toBe("Couldn't load the market");
    expect(text(el, '.why')).toBe('Retrying…');
    expect(el.getAttribute('role')).toBe('alert');
  });
});
