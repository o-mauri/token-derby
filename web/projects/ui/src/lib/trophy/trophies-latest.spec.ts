import { TestBed } from '@angular/core/testing';
import type { Trophy } from '@token-derby/shared';
import { SAMPLE_CABINET } from './fixtures';
import { TrophiesLatest } from './trophies-latest';

async function render(trophies: readonly Trophy[]) {
  const f = TestBed.createComponent(TrophiesLatest);
  f.componentRef.setInput('trophies', trophies);
  await f.whenStable();
  return f.nativeElement as HTMLElement;
}

describe('TrophiesLatest', () => {
  it('shows the five newest, each labelled', async () => {
    const el = await render([...SAMPLE_CABINET].reverse());
    const sprites = [...el.querySelectorAll('[role="img"]')];
    expect(sprites).toHaveLength(5);
    expect(sprites.map((s) => s.getAttribute('aria-label')!.split(', ').at(-1))).toEqual(['28 Nov 2026', '28 Nov 2026', '27 Nov 2026', '27 Nov 2026', '26 Nov 2026']);
    expect(el.querySelectorAll('td-trophy')).toHaveLength(5);
  });

  it('renders nothing without trophies', async () => {
    const el = await render([]);
    expect(el.querySelector('ul')).toBeNull();
  });
});
