import { describe, it, expect } from 'vitest';
import {
  ACHIEVEMENTS, ACHIEVEMENT_NAMES, MIDRACE_ACHIEVEMENT_IDS, achievementById,
  isAchievementRace, raceLiveDurationMs, MIDRACE_XP,
} from '../src/index.js';
import type { AchievementFamily, Race } from '../src/index.js';

const family = (f: AchievementFamily) => ACHIEVEMENTS.filter(a => a.family === f);

describe('registry', () => {
  it('has 66 unique ids', () => {
    expect(ACHIEVEMENTS).toHaveLength(66);
    expect(new Set(ACHIEVEMENTS.map(a => a.id)).size).toBe(66);
  });

  it('every family has 5 steps bronze to legendary with targets', () => {
    const tiers = ['bronze', 'silver', 'gold', 'platinum', 'legendary'];
    const targets = {
      races: [1, 10, 50, 100, 500],
      wins: [1, 5, 25, 50, 100],
      podiums: [1, 10, 50, 100, 250],
      tokens: [1e7, 1e8, 5e8, 1e9, 5e9],
      hats: [1, 5, 10, 25, 50],
    } as const;
    for (const f of Object.keys(targets) as AchievementFamily[]) {
      expect(family(f).map(a => a.tier)).toEqual(tiers);
      expect(family(f).map(a => a.target)).toEqual(targets[f]);
      expect(new Set(family(f).map(a => a.scene))).toEqual(new Set([`family-${f}`]));
    }
  });

  it('family XP', () => {
    expect(family('races').map(a => a.xp)).toEqual([10, 25, 75, 150, 500]);
    expect(family('wins').map(a => a.xp)).toEqual([25, 50, 125, 250, 500]);
    expect(family('podiums').map(a => a.xp)).toEqual([15, 40, 100, 200, 500]);
    expect(family('tokens').map(a => a.xp)).toEqual([10, 40, 100, 200, 500]);
    expect(family('hats').map(a => a.xp)).toEqual([10, 30, 60, 150, 350]);
  });

  it('secrets carry no name or description', () => {
    const secrets = ACHIEVEMENTS.filter(a => a.secret);
    expect(secrets).toHaveLength(7);
    for (const s of secrets) {
      expect('name' in s).toBe(false);
      expect('description' in s).toBe(false);
    }
  });

  it('secret-1 is the only repeatable secret', () => {
    const rep = ACHIEVEMENTS.filter(a => a.secret && a.repeatable).map(a => a.id);
    expect(rep).toEqual(['secret-1']);
  });

  it('every ACHIEVEMENT_NAMES entry maps to an in-race id', () => {
    for (const name of ACHIEVEMENT_NAMES) {
      const def = achievementById(MIDRACE_ACHIEVEMENT_IDS[name]);
      expect(def.section).toBe('in-race');
      expect(def.name).toBe(name);
    }
  });

  it('in-race defs are paid in race at their MIDRACE_XP value, and no other def is', () => {
    const xpFor: Record<string, number> = {
      racer: MIDRACE_XP.racer, overtake: MIDRACE_XP.overtake, pacesetter: MIDRACE_XP.pacesetter,
      stampede: MIDRACE_XP.stampede, 'took-the-lead': MIDRACE_XP.took_lead, comeback: MIDRACE_XP.comeback,
      'pulled-away': MIDRACE_XP.pulled_away, marathon: MIDRACE_XP.marathon, charge: MIDRACE_XP.charge,
    };
    const inRace = ACHIEVEMENTS.filter(a => a.section === 'in-race');
    expect(inRace.map(a => a.id).sort()).toEqual(Object.keys(xpFor).sort());
    for (const a of inRace) {
      expect(a.paid_in_race).toBe(true);
      expect(a.xp).toBe(xpFor[a.id]);
    }
    for (const name of ACHIEVEMENT_NAMES) {
      expect(achievementById(MIDRACE_ACHIEVEMENT_IDS[name]).paid_in_race).toBe(true);
    }
    expect(ACHIEVEMENTS.filter(a => a.paid_in_race).length).toBe(inRace.length);
  });
});

describe('trigger and backfill table', () => {
  const NOT_BACKFILLED = ['marathon', 'charge', 'wire-to-wire', 'snatched-it', 'secret-2', 'last-to-first'];
  const LEAGUE_ROLLOVER = ['top-flight', 'division-champion', 'ultimate-champion', 'promoted', 'great-escape', 'yo-yo'];
  const HAT_GAINED = ['hats-1', 'hats-5', 'hats-10', 'hats-25', 'hats-50', 'rare-find', 'epic-find', 'legendary-find'];

  it('pins trigger and backfill for every id', () => {
    for (const a of ACHIEVEMENTS) {
      const trigger = LEAGUE_ROLLOVER.includes(a.id) ? 'league-rollover'
        : HAT_GAINED.includes(a.id) ? 'hat-gained' : 'race-finish';
      expect([a.id, a.trigger]).toEqual([a.id, trigger]);
      expect([a.id, a.backfill]).toEqual([a.id, !NOT_BACKFILLED.includes(a.id)]);
    }
  });

  it('every toast id triggers on race-finish', () => {
    for (const id of Object.values(MIDRACE_ACHIEVEMENT_IDS)) {
      expect(achievementById(id).trigger).toBe('race-finish');
    }
  });
});

describe('isAchievementRace', () => {
  const H = 3_600_000;
  const now = new Date('2026-01-02T00:00:00Z');
  const race = (hoursLive: number, org = true): Race => {
    const t = new Date(now.getTime() - hoursLive * H).toISOString();
    return { org_id: org ? 'org' : undefined, start_time: t, created_at: t } as Race;
  };
  const jockeys = (...ids: string[]) => ids.map(user_id => ({ user_id }));

  it('rejects a non-org race', () => {
    expect(isAchievementRace(race(3, false), jockeys('a', 'b', 'c'), now)).toBe(false);
  });
  it('rejects two jockeys', () => {
    expect(isAchievementRace(race(3), jockeys('a', 'b'), now)).toBe(false);
  });
  it('rejects 3 jockeys over 2.5h', () => {
    expect(isAchievementRace(race(2.5), jockeys('a', 'b', 'c'), now)).toBe(false);
  });
  it('accepts 3 jockeys over 3h in an org', () => {
    expect(isAchievementRace(race(3), jockeys('a', 'b', 'c'), now)).toBe(true);
  });
  it('rejects 3 horses with only 2 distinct users', () => {
    expect(isAchievementRace(race(3), jockeys('a', 'a', 'b'), now)).toBe(false);
  });
});

describe('raceLiveDurationMs', () => {
  const now = new Date('2026-01-02T00:00:00Z');
  it('clamps a back-dated start_time to created_at', () => {
    const race = { start_time: '2025-01-01T00:00:00Z', created_at: '2026-01-01T23:00:00Z' };
    expect(raceLiveDurationMs(race, now)).toBe(3_600_000);
  });
  it('never goes negative', () => {
    const race = { start_time: '2026-01-03T00:00:00Z', created_at: '2026-01-03T00:00:00Z' };
    expect(raceLiveDurationMs(race, now)).toBe(0);
  });
});
