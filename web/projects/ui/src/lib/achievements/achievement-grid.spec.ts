import { TestBed } from '@angular/core/testing';
import { AchievementGrid } from './achievement-grid';
import { SAMPLE_FAMILY, SAMPLE_GRID } from './fixtures';
import type { BadgeItem } from './models';

async function render(items: readonly BadgeItem[], ladder = false) {
  const f = TestBed.createComponent(AchievementGrid);
  f.componentRef.setInput('items', items);
  f.componentRef.setInput('ladder', ladder);
  await f.whenStable();
  return f.nativeElement as HTMLElement;
}
const text = (el: Element | null) => el?.textContent?.replace(/\s+/g, ' ').trim();

describe('AchievementGrid', () => {
  it('a ladder joins each step to the last, gold while earned', async () => {
    const el = await render(SAMPLE_FAMILY, true);
    const items = [...el.querySelectorAll('.item')];
    expect(items).toHaveLength(5);
    expect(items[0]!.querySelector('.conn')).toBeNull();
    expect(items.slice(1).every((i) => i.querySelector('.conn'))).toBe(true);
    expect(items.map((i) => i.classList.contains('locked'))).toEqual([false, false, false, true, true]);
  });

  it('shows the date when earned and a progress bar when not', async () => {
    const el = await render(SAMPLE_FAMILY, true);
    const [earned, , , , legend] = [...el.querySelectorAll('.item')];
    expect(text(earned!.querySelector('.date'))).toBe('3 Oct 2026');
    expect(earned!.querySelector('.bar')).toBeNull();
    expect(legend!.querySelector('.bar')!.getAttribute('aria-valuenow')).toBe('31');
    expect(text(legend!.querySelector('.pct'))).toBe('31%');
    expect(legend!.querySelector<HTMLElement>('.bar i')!.style.width).toBe('31%');
  });

  it('labels every badge, with ×N on earned repeatables and a note on locked singles', async () => {
    const el = await render(SAMPLE_GRID);
    const [stampede, marathon, , secret] = [...el.querySelectorAll('.item')];
    expect(el.querySelector('.conn')).toBeNull();
    expect(text(stampede!.querySelector('.count'))).toBe('×12');
    expect(text(stampede!.querySelector('.xp'))).toBe('+2 XP each');
    expect(text(stampede!.querySelector('.date'))).toBe('last 17 Nov 2026');
    expect(marathon!.querySelector('.count')).toBeNull();
    expect(text(marathon!.querySelector('.note'))).toBe('Not yet earned');
    expect(text(secret!.querySelector('.name'))).toBe('???');
    expect(text(secret!.querySelector('.desc'))).toBe('Keep racing to find it');
    expect(secret!.querySelector('.note, .date, .bar')).toBeNull();
  });

  it('hides the count on a repeatable earned only once', async () => {
    const once = SAMPLE_GRID.map((i) => (i.id === 'stampede' ? { ...i, count: 1 } : i));
    const el = await render(once);
    expect(el.querySelector('.item .count')).toBeNull();
  });
});
