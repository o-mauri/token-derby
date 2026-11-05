import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SECTIONS } from '../fixture';
import type { MarketRow } from '../models';
import { MarketBoard } from './market-board';

async function render() {
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  const f = TestBed.createComponent(MarketBoard);
  f.componentRef.setInput('sections', SECTIONS);
  f.componentRef.setInput('rowLink', (row: MarketRow) => ['/market', 'acme', 'K7QX', row.id]);
  await f.whenStable();
  return f.nativeElement as HTMLElement;
}

describe('MarketBoard', () => {
  it('heads each section, with the runner count for a division', async () => {
    const el = await render();
    expect([...el.querySelectorAll('.heading')].map((h) => h.textContent?.trim())).toEqual([
      'The race', 'Premier · 4 runners', 'Contenders · 3 runners',
    ]);
  });

  it('renders a row per market, each linking to its chart', async () => {
    const el = await render();
    const rows = [...el.querySelectorAll('td-market-row')];
    expect(rows.length).toBe(SECTIONS.flatMap((s) => s.rows).length);
    expect(rows.map((r) => r.querySelector('a.row')?.getAttribute('href'))).toEqual([
      '/market/acme/K7QX/win', '/market/acme/K7QX/podium', '/market/acme/K7QX/division-1',
      '/market/acme/K7QX/division-1-podium', '/market/acme/K7QX/division-2',
    ]);
  });
});
