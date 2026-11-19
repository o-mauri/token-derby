import type { GetAchievementsResponse } from '@token-derby/shared';
import { achievementsModel } from './achievements-model';

const res = (over: Partial<GetAchievementsResponse> = {}): GetAchievementsResponse => ({
  grants: [], secrets: [], progress: { races: 0, wins: 0, podiums: 0, tokens: 0, hats: 0 }, hidden_secrets: 6, ...over,
});
const g = (id: string, last_at: string, count = 1, first_at = last_at) => ({ id, count, first_at, last_at }) as GetAchievementsResponse['grants'][number];
const item = (m: ReturnType<typeof achievementsModel>, id: string) =>
  [...m.families.flatMap((f) => f.steps), ...m.sections.flatMap((s) => s.items)].find((i) => i.id === id)!;

describe('achievementsModel', () => {
  it('counts unlocked out of every achievement, and passes hidden secrets through', () => {
    const m = achievementsModel(res({ grants: [g('racer', '2026-11-01T00:00:00Z', 3), g('wins-1', '2026-10-01T00:00:00Z')], hidden_secrets: 5 }));
    expect(m.unlocked).toBe(2);
    expect(m.total).toBe(65);
    expect(m.hiddenSecrets).toBe(5);
  });

  it('latest sorts by last_at and keeps one row per repeatable', () => {
    const m = achievementsModel(res({
      grants: [
        g('races-1', '2026-10-01T00:00:00Z'), g('stampede', '2026-11-17T09:00:00Z', 12, '2026-10-02T00:00:00Z'),
        g('races-10', '2026-11-02T00:00:00Z'), g('wins-1', '2026-11-02T00:00:00Z'), g('bridesmaid', '2026-11-10T00:00:00Z', 2),
        g('league-debut', '2026-09-01T00:00:00Z'),
      ],
    }));
    expect(m.latest.map((l) => l.id)).toEqual(['stampede', 'bridesmaid', 'races-10', 'wins-1', 'races-1']);
    expect(m.latest[0]).toMatchObject({ name: 'Stampede!', kind: 'In-race', date: '17 Nov 2026', count: 12, repeatable: true });
    expect(m.latest[1]!.kind).toBe('Race result');
    expect(m.latest[2]!.kind).toBe('Races · silver');
  });

  it('kind lines by family or section', () => {
    const m = achievementsModel(res({
      grants: [g('races-500', '2026-11-05T00:00:00Z'), g('hat-trick', '2026-11-04T00:00:00Z'), g('promoted', '2026-11-03T00:00:00Z'), g('ghost-horse', '2026-11-02T00:00:00Z')],
      secrets: [{ id: 'ghost-horse', name: 'Ghost Horse', description: 'Entered a race and scored nothing' }],
    }));
    expect(m.latest.map((l) => `${l.name}: ${l.kind}`)).toEqual(['Iron Horse: Races · legendary', 'Hat-Trick: Career', 'Promoted: League', 'Ghost Horse: Secret']);
  });

  it('xp and date labels', () => {
    const m = achievementsModel(res({ grants: [g('stampede', '2026-11-17T23:30:00Z', 4), g('top-flight', '2026-11-17T00:10:00Z')] }));
    expect(item(m, 'stampede')).toMatchObject({ xpLabel: '+2 XP each', dateLabel: 'last 17 Nov 2026', count: 4, locked: false });
    expect(item(m, 'top-flight')).toMatchObject({ xpLabel: '+100 XP', dateLabel: '17 Nov 2026', progressPct: null });
    expect(item(m, 'marathon')).toMatchObject({ xpLabel: '+15 XP each', dateLabel: null, note: 'Not yet earned', locked: true });
  });

  it('progress 31% for 31/100 wins', () => {
    const m = achievementsModel(res({
      grants: [g('wins-1', '2026-10-01T00:00:00Z'), g('wins-5', '2026-10-02T00:00:00Z'), g('wins-25', '2026-10-03T00:00:00Z')],
      progress: { races: 0, wins: 31, podiums: 0, tokens: 6_000_000_000, hats: 0 },
    }));
    expect(item(m, 'wins-50').progressPct).toBe(62);
    expect(item(m, 'wins-100')).toMatchObject({ progressPct: 31, locked: true, dateLabel: null, note: null });
    expect(item(m, 'wins-25').progressPct).toBeNull();
    expect(item(m, 'tokens-5b').progressPct).toBe(99);
  });

  it('locked secrets render as ???', () => {
    const m = achievementsModel(res({
      grants: [g('ghost-horse', '2026-11-02T00:00:00Z', 2)],
      secrets: [{ id: 'ghost-horse', name: 'Ghost Horse', description: 'Entered a race and scored nothing' }],
    }));
    const secret = m.sections.find((s) => s.id === 'secret')!.items;
    expect(secret).toHaveLength(6);
    expect(secret[0]).toMatchObject({ name: 'Ghost Horse', description: 'Entered a race and scored nothing', xpLabel: '+5 XP each', scene: 'ghost-horse', locked: false });
    expect(secret[1]).toMatchObject({ name: '???', description: 'Keep racing to find it', xpLabel: '+? XP', scene: 'question', locked: true, note: null });
  });

  it('orders families and sections, with finds and streaks in Career', () => {
    const m = achievementsModel(res());
    expect(m.families.map((f) => f.family)).toEqual(['races', 'wins', 'podiums', 'tokens', 'hats']);
    expect(m.families.every((f) => f.steps.length === 5)).toBe(true);
    expect(m.sections.map((s) => s.id)).toEqual(['career', 'in-race', 'results', 'league', 'secret']);
    expect(m.sections[0]!.items.map((i) => i.id)).toEqual(['rare-find', 'epic-find', 'legendary-find', 'hat-trick', 'podium-run']);
  });
});
