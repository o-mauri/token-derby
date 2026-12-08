import { TestBed } from '@angular/core/testing';
import { AchievementsLatest } from './latest-list';
import { SAMPLE_LATEST } from './fixtures';
import type { LatestItem } from './models';

async function render(items: readonly LatestItem[]) {
  const f = TestBed.createComponent(AchievementsLatest);
  f.componentRef.setInput('items', items);
  await f.whenStable();
  return f.nativeElement as HTMLElement;
}
const text = (el: Element | null) => el?.textContent?.replace(/\s+/g, ' ').trim();

describe('AchievementsLatest', () => {
  it('lists each achievement with its badge, kind and date, and ×N only for repeatables', async () => {
    const el = await render(SAMPLE_LATEST);
    const rows = [...el.querySelectorAll('.row')];
    expect(rows).toHaveLength(5);
    expect(rows[0]!.querySelector('td-achievement-badge')).not.toBeNull();
    expect(text(rows[0]!.querySelector('.name'))).toBe('Stampede!');
    expect(text(rows[0]!.querySelector('.count'))).toBe('×12');
    expect(text(rows[0]!.querySelector('.date'))).toBe('17 Nov 2026');
    expect(text(rows[1]!.querySelector('.kind'))).toBe('Races · legendary');
    expect(rows[1]!.querySelector('.count')).toBeNull();
  });

  it('hides the count on a repeatable earned only once', async () => {
    const el = await render([{ ...SAMPLE_LATEST[0]!, count: 1 }]);
    expect(el.querySelector('.count')).toBeNull();
  });

  it('says so when there is nothing yet', async () => {
    const el = await render([]);
    expect(el.querySelector('.row')).toBeNull();
    expect(text(el.querySelector('.empty'))).toBe('No achievements yet. Go race!');
  });
});
