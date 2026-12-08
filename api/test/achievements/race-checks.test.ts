import { describe, it, expect } from 'vitest';
import type { Horse, Race, RaceAchievementId } from '@token-derby/shared';
import { RACE_CHECKS, nextStats } from '../../src/achievements/race-checks.js';
import { SECRET_TEXT } from '../../src/achievements/secrets.js';
import type { FinishedHorse, RaceFinishCtx } from '../../src/achievements/context.js';
import type { AchStats } from '../../src/db/achievements.js';

const START = '2026-03-02T09:00:00Z'; // Monday
const END = '2026-03-02T19:00:00Z';
const startMs = Date.parse(START);
const endMs = Date.parse(END);

const race = (o: Partial<Race> = {}): Race =>
  ({ race_id: 'r', name: 'r', start_time: START, end_time: END, tz: 'UTC', org_id: 'o', ...o }) as Race;

const stats = (o: Partial<AchStats> = {}): AchStats => ({
  races: 0, wins: 0, podiums: 0, tokens: 0, win_streak: 0, podium_streak: 0,
  league_fixtures: 0, nemesis_user_id: null, nemesis_run: 0, version: 0, ...o,
});

const horse = (rank: number, tokens: number, o: Partial<Horse> = {}): FinishedHorse =>
  ({
    horse_id: `h${rank}`, user_id: `u${rank}`, rank, final_scored_tokens: tokens,
    joined_at: '2026-03-02T09:30:00Z', equipped_hat: { id: 'hat' }, ...o,
  }) as unknown as FinishedHorse;

function ctx(field: FinishedHorse[], meRank: number, o: Partial<RaceFinishCtx> = {}): RaceFinishCtx {
  return {
    race: race(), field, me: field.find(h => h.rank === meRank)!, stats: stats(),
    finished_at: END, ...o,
  };
}
const run = (id: RaceAchievementId, c: RaceFinishCtx) => RACE_CHECKS[id](c);
const five = [horse(1, 500), horse(2, 400), horse(3, 300), horse(4, 200), horse(5, 100)];

describe('in-race tallies', () => {
  it('return the horse counters', () => {
    const me = horse(1, 10, {
      racer_awards: 2, overtake_awards: 3, pacesetter_awards: 1, lead_take_awards: 4,
      comeback_awarded: true, stampede_awards: 2, pulled_away_awards: 5, marathon_awards: 1, charge_awards: 6,
    });
    const c = ctx([me, horse(2, 5)], 1);
    expect([
      run('racer', c), run('overtake', c), run('pacesetter', c), run('took-the-lead', c), run('comeback', c),
      run('stampede', c), run('pulled-away', c), run('marathon', c), run('charge', c),
    ]).toEqual([2, 3, 1, 4, 1, 2, 5, 1, 6]);
  });
  it('legacy rows count 1 from the timestamps and 0 when absent', () => {
    const legacy = ctx([horse(1, 10, { last_stampede_at: 5, last_pulled_away_at: 6 }), horse(2, 5)], 1);
    expect(run('stampede', legacy)).toBe(1);
    expect(run('pulled-away', legacy)).toBe(1);
    const bare = ctx([horse(1, 10), horse(2, 5)], 1);
    expect(run('stampede', bare)).toBe(0);
    expect(run('comeback', bare)).toBe(0);
  });
});

describe('results', () => {
  it('photo-finish: winner under 1.01x second', () => {
    expect(run('photo-finish', ctx([horse(1, 1009), horse(2, 1000)], 1))).toBe(1);
    expect(run('photo-finish', ctx([horse(1, 1010), horse(2, 1000)], 1))).toBe(0);
    expect(run('photo-finish', ctx([horse(1, 1009), horse(2, 1000)], 2))).toBe(0);
  });
  it('runaway: winner at least 2x second', () => {
    expect(run('runaway', ctx([horse(1, 2000), horse(2, 1000)], 1))).toBe(1);
    expect(run('runaway', ctx([horse(1, 1999), horse(2, 1000)], 1))).toBe(0);
    expect(run('runaway', ctx([horse(1, 2000), horse(2, 1000)], 2))).toBe(0);
  });
  it('bridesmaid: 2nd', () => {
    expect(run('bridesmaid', ctx(five, 2))).toBe(1);
    expect(run('bridesmaid', ctx(five, 3))).toBe(0);
  });
  it('wooden-spoon needs a field of 5+', () => {
    expect(run('wooden-spoon', ctx(five, 5))).toBe(1);
    expect(run('wooden-spoon', ctx(five.slice(0, 4), 4))).toBe(0);
  });
  it('last-to-first', () => {
    // 10% of the 10h race is 1h in last place.
    const hour = 3_600_000;
    expect(run('last-to-first', ctx([horse(1, 9, { last_place_ms: hour }), horse(2, 1)], 1))).toBe(1);
    expect(run('last-to-first', ctx([horse(1, 9, { last_place_ms: hour - 1, was_in_last: true }), horse(2, 1)], 1))).toBe(0);
    expect(run('last-to-first', ctx([horse(1, 9), horse(2, 1)], 1))).toBe(0);
    expect(run('last-to-first', ctx([horse(1, 9), horse(2, 1, { last_place_ms: hour })], 2))).toBe(0);
    // An early finish shortens the race the share is taken from.
    const short = race({ ended_at: '2026-03-02T14:00:00Z' });
    expect(run('last-to-first', ctx([horse(1, 9, { last_place_ms: hour / 2 }), horse(2, 1)], 1, { race: short }))).toBe(1);
  });
  it('wire-to-wire', () => {
    expect(run('wire-to-wire', ctx([horse(1, 9, { led_since_warmup: true }), horse(2, 1)], 1))).toBe(1);
    expect(run('wire-to-wire', ctx([horse(1, 9, { led_since_warmup: true }), horse(2, 1)], 2))).toBe(0);
    expect(run('wire-to-wire', ctx([horse(1, 9), horse(2, 1)], 1))).toBe(0);
  });
  it('snatched-it: lead taken in the final 5% and won', () => {
    const edge = endMs - 0.05 * (endMs - startMs);
    expect(run('snatched-it', ctx([horse(1, 9, { last_took_lead_at: edge }), horse(2, 1)], 1))).toBe(1);
    expect(run('snatched-it', ctx([horse(1, 9, { last_took_lead_at: edge - 1 }), horse(2, 1)], 1))).toBe(0);
    expect(run('snatched-it', ctx([horse(1, 9), horse(2, 1)], 1))).toBe(0);
  });
  it('weekend-warrior spans Saturday and Sunday in race.tz', () => {
    const f = [horse(1, 2), horse(2, 1)];
    const sat = (s: string, e: string, tz: string) =>
      ctx(f, 1, { race: race({ start_time: s, end_time: e, tz }) });
    expect(run('weekend-warrior', sat('2026-03-07T20:00:00Z', '2026-03-08T04:00:00Z', 'UTC'))).toBe(1);
    expect(run('weekend-warrior', sat('2026-03-06T20:00:00Z', '2026-03-07T04:00:00Z', 'UTC'))).toBe(0);
    expect(run('weekend-warrior', sat('2026-03-08T01:00:00Z', '2026-03-08T09:00:00Z', 'UTC'))).toBe(0);
    // 23:00 UTC Friday is already Saturday in Tokyo; 20:00 UTC Saturday is Sunday there.
    expect(run('weekend-warrior', sat('2026-03-06T23:00:00Z', '2026-03-07T20:00:00Z', 'Asia/Tokyo'))).toBe(1);
    expect(run('weekend-warrior', sat('2026-03-06T23:00:00Z', '2026-03-07T20:00:00Z', 'UTC'))).toBe(0);
    expect(run('weekend-warrior', sat('2026-03-06T23:00:00Z', '2026-03-07T10:00:00Z', 'America/Los_Angeles'))).toBe(0);
  });
  it('fashionably-late: joined at/after midpoint, podium', () => {
    const mid = new Date(startMs + 0.5 * (endMs - startMs)).toISOString();
    const early = new Date(startMs + 0.5 * (endMs - startMs) - 1000).toISOString();
    expect(run('fashionably-late', ctx([horse(1, 9, { joined_at: mid }), horse(2, 1)], 1))).toBe(1);
    expect(run('fashionably-late', ctx([horse(1, 9, { joined_at: early }), horse(2, 1)], 1))).toBe(0);
    expect(run('fashionably-late', ctx([...five.slice(0, 3), horse(4, 5, { joined_at: mid })], 4))).toBe(0);
  });
  it('early-bird: earliest joined_at', () => {
    const f = [horse(1, 9, { joined_at: '2026-03-02T09:40:00Z' }), horse(2, 1, { joined_at: '2026-03-02T09:10:00Z' })];
    expect(run('early-bird', ctx(f, 2))).toBe(1);
    expect(run('early-bird', ctx(f, 1))).toBe(0);
  });
  it('early-bird: compares by horse_id so copies work', () => {
    const f = [horse(1, 9, { joined_at: '2026-03-02T09:40:00Z' }), horse(2, 1, { joined_at: '2026-03-02T09:10:00Z' })];
    expect(run('early-bird', ctx(f, 2, { me: { ...f[1]! } }))).toBe(1);
  });
  it('glass-cannon: won with no hat', () => {
    expect(run('glass-cannon', ctx([horse(1, 9, { equipped_hat: undefined }), horse(2, 1)], 1))).toBe(1);
    expect(run('glass-cannon', ctx([horse(1, 9), horse(2, 1)], 1))).toBe(0);
    expect(run('glass-cannon', ctx([horse(1, 9), horse(2, 1, { equipped_hat: undefined })], 2))).toBe(0);
  });
});

describe('secrets', () => {
  it('secret-1: scored nothing', () => {
    expect(run('secret-1', ctx([horse(1, 9), horse(2, 0)], 2))).toBe(1);
    expect(run('secret-1', ctx([horse(1, 9), horse(2, 1)], 2))).toBe(0);
  });
  it('secret-2: led at half, finished last', () => {
    expect(run('secret-2', ctx([horse(1, 9), horse(2, 1, { rank_at_half: 1 })], 2))).toBe(1);
    expect(run('secret-2', ctx([horse(1, 9, { rank_at_half: 1 }), horse(2, 1)], 1))).toBe(0);
    expect(run('secret-2', ctx([horse(1, 9), horse(2, 1, { rank_at_half: 2 })], 2))).toBe(0);
  });
  it('secret-3: first score after 25%, podium', () => {
    const q = startMs + 0.25 * (endMs - startMs);
    const at = (ms: number) => new Date(ms).toISOString();
    expect(run('secret-3', ctx([horse(1, 9, { first_scored_at: at(q) }), horse(2, 1)], 1))).toBe(1);
    expect(run('secret-3', ctx([horse(1, 9, { first_scored_at: at(q - 1000) }), horse(2, 1)], 1))).toBe(0);
    expect(run('secret-3', ctx([...five.slice(0, 3), horse(4, 5, { first_scored_at: at(q) })], 4))).toBe(0);
  });
  it('secret-4: last within 1% of the horse ahead', () => {
    expect(run('secret-4', ctx([horse(1, 900), horse(2, 1000), horse(3, 991)].map((h, i) => ({ ...h, rank: i + 1 })), 3))).toBe(1);
    expect(run('secret-4', ctx([horse(1, 1000), horse(2, 980)], 2))).toBe(0);
    expect(run('secret-4', ctx([horse(1, 1000), horse(2, 995)], 1))).toBe(0);
  });
  it('secret-6: middle of an odd field', () => {
    expect(run('secret-6', ctx(five, 3))).toBe(1);
    expect(run('secret-6', ctx(five, 2))).toBe(0);
    expect(run('secret-6', ctx(five.slice(0, 4), 2))).toBe(0);
  });
  it('secret-5: third consecutive finish directly behind the same user', () => {
    const f = [horse(1, 9, { user_id: 'X' }), horse(2, 5, { user_id: 'me' })];
    expect(run('secret-5', ctx(f, 2, { stats: stats({ nemesis_user_id: 'X', nemesis_run: 2 }) }))).toBe(1);
    expect(run('secret-5', ctx(f, 2, { stats: stats({ nemesis_user_id: 'X', nemesis_run: 3 }) }))).toBe(0);
    expect(run('secret-5', ctx(f, 2, { stats: stats({ nemesis_user_id: 'Y', nemesis_run: 2 }) }))).toBe(0);
  });
  it('secret-7: won wearing a London limited edition hat', () => {
    const wearing = (id: string) => ({ equipped_hat: { id, variant: 0 } }) as unknown as Partial<Horse>;
    expect(run('secret-7', ctx([horse(1, 9, wearing('london_bus')), horse(2, 1)], 1))).toBe(1);
    expect(run('secret-7', ctx([horse(1, 9, wearing('bearskin')), horse(2, 1)], 1))).toBe(1);
    expect(run('secret-7', ctx([horse(1, 9, wearing('hat')), horse(2, 1)], 1))).toBe(0);
    expect(run('secret-7', ctx([horse(1, 9), horse(2, 1, wearing('london_bus'))], 2))).toBe(0);
    expect(run('secret-7', ctx([horse(1, 9, { equipped_hat: undefined }), horse(2, 1)], 1))).toBe(0);
  });
  it('has text for every secret', () => {
    expect(Object.keys(SECRET_TEXT).sort()).toEqual(
      ['secret-1', 'secret-2', 'secret-3', 'secret-4', 'secret-5', 'secret-6', 'secret-7']);
    expect(SECRET_TEXT['secret-2'].name).toBe('The Hare');
  });
});

describe('career', () => {
  const f = [horse(1, 100), horse(2, 50)];
  it('hat-trick on the third consecutive win only', () => {
    expect(run('hat-trick', ctx(f, 1, { stats: stats({ win_streak: 2 }) }))).toBe(1);
    expect(run('hat-trick', ctx(f, 1, { stats: stats({ win_streak: 3 }) }))).toBe(0);
    expect(run('hat-trick', ctx(f, 2, { stats: stats({ win_streak: 2 }) }))).toBe(0);
  });
  it('podium-run on the fifth consecutive podium only', () => {
    expect(run('podium-run', ctx(f, 2, { stats: stats({ podium_streak: 4 }) }))).toBe(1);
    expect(run('podium-run', ctx(f, 2, { stats: stats({ podium_streak: 5 }) }))).toBe(0);
    expect(run('podium-run', ctx(five, 4, { stats: stats({ podium_streak: 4 }) }))).toBe(0);
  });
  it('races-100 crosses once', () => {
    expect(run('races-100', ctx(f, 1, { stats: stats({ races: 99 }) }))).toBe(1);
    expect(run('races-100', ctx(f, 1, { stats: stats({ races: 100 }) }))).toBe(0);
    expect(run('races-100', ctx(f, 1, { stats: stats({ races: 98 }) }))).toBe(0);
  });
  it('wins, podiums and tokens families cross targets', () => {
    expect(run('wins-5', ctx(f, 1, { stats: stats({ wins: 4 }) }))).toBe(1);
    expect(run('wins-5', ctx(f, 2, { stats: stats({ wins: 4 }) }))).toBe(0);
    expect(run('podiums-10', ctx(f, 2, { stats: stats({ podiums: 9 }) }))).toBe(1);
    expect(run('tokens-10m', ctx([horse(1, 2_000_000), horse(2, 1)], 1, { stats: stats({ tokens: 9_000_000 }) }))).toBe(1);
    expect(run('tokens-10m', ctx([horse(1, 2_000_000), horse(2, 1)], 1, { stats: stats({ tokens: 10_000_000 }) }))).toBe(0);
  });
});

describe('league', () => {
  const f = [horse(1, 9, { user_id: 'me' }), horse(2, 5, { user_id: 'champ' })];
  const lg = (o = {}) => ({ final_round: false, reigning_ultimate_user_ids: [], my_division: 1, division_rank: 1, ...o });
  it('league-debut on the first league fixture only', () => {
    expect(run('league-debut', ctx(f, 1, { league: lg() }))).toBe(1);
    expect(run('league-debut', ctx(f, 1, { league: lg(), stats: stats({ league_fixtures: 1 }) }))).toBe(0);
    expect(run('league-debut', ctx(f, 1))).toBe(0);
  });
  it('swan-song: final round and first in division', () => {
    expect(run('swan-song', ctx(f, 1, { league: lg({ final_round: true }) }))).toBe(1);
    expect(run('swan-song', ctx(f, 1, { league: lg({ final_round: true, division_rank: 2 }) }))).toBe(0);
    expect(run('swan-song', ctx(f, 1, { league: lg({ final_round: false }) }))).toBe(0);
    expect(run('swan-song', ctx(f, 1))).toBe(0);
  });
  it('giant-killer: finished ahead of a reigning champion', () => {
    const league = lg({ reigning_ultimate_user_ids: ['champ'] });
    expect(run('giant-killer', ctx(f, 1, { league }))).toBe(1);
    expect(run('giant-killer', ctx(f, 2, { league }))).toBe(0);
    expect(run('giant-killer', ctx(f, 1, { league: lg() }))).toBe(0);
    expect(run('giant-killer', ctx(f, 1))).toBe(0);
  });
});

describe('nextStats', () => {
  it('updates counters, streaks and tokens', () => {
    const c = ctx([horse(1, 100), horse(2, 50)], 1, { stats: stats({ races: 3, wins: 1, win_streak: 1, tokens: 10 }) });
    expect(nextStats(c)).toMatchObject({ races: 4, wins: 2, podiums: 1, tokens: 110, win_streak: 2, podium_streak: 1, league_fixtures: 0 });
  });
  it('resets streaks on a miss and counts league fixtures', () => {
    const c = ctx(five, 4, {
      stats: stats({ win_streak: 2, podium_streak: 4 }),
      league: { final_round: false, reigning_ultimate_user_ids: [], my_division: 1, division_rank: 1 },
    });
    expect(nextStats(c)).toMatchObject({ win_streak: 0, podium_streak: 0, league_fixtures: 1 });
  });
  it('tracks the nemesis run', () => {
    const f = [horse(1, 9, { user_id: 'X' }), horse(2, 5, { user_id: 'me' })];
    expect(nextStats(ctx(f, 2, { stats: stats({ nemesis_user_id: 'X', nemesis_run: 1 }) })))
      .toMatchObject({ nemesis_user_id: 'X', nemesis_run: 2 });
    expect(nextStats(ctx(f, 2, { stats: stats({ nemesis_user_id: 'Y', nemesis_run: 2 }) })))
      .toMatchObject({ nemesis_user_id: 'X', nemesis_run: 1 });
    expect(nextStats(ctx(f, 1, { stats: stats({ nemesis_user_id: 'X', nemesis_run: 2 }) })))
      .toMatchObject({ nemesis_user_id: null, nemesis_run: 0 });
  });
});
