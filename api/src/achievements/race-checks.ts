import { achievementById, LONDON_HAT_IDS, type Horse, type RaceAchievementId } from '@token-derby/shared';
import type { AchStats } from '../db/achievements.js';
import type { Check, FinishedHorse, RaceFinishCtx } from './context.js';

const DAY_MS = 86_400_000;
const MAX_RACE_DAYS = 400;

const won = (c: RaceFinishCtx) => c.me.rank === 1;
const last = (c: RaceFinishCtx) => c.me.rank === c.field.length;
// Last to First: at least this share of the race spent in last place.
const LAST_TO_FIRST_SHARE = 0.1;
const raceMs = (c: RaceFinishCtx) =>
  Date.parse(c.race.ended_at ?? c.race.end_time) - Date.parse(c.race.start_time);
const byRank = (c: RaceFinishCtx, rank: number): FinishedHorse | undefined =>
  c.field.find(h => h.rank === rank);
const startMs = (c: RaceFinishCtx) => Date.parse(c.race.start_time);
const endMs = (c: RaceFinishCtx) => Date.parse(c.race.end_time);
const flag = (b: boolean) => (b ? 1 : 0);

function localDate(ms: number, tz: string): number {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date(ms));
  const get = (t: string) => Number(parts.find(p => p.type === t)!.value);
  return Date.UTC(get('year'), get('month') - 1, get('day'));
}

// True when a Saturday and the Sunday after it are both covered (race tz).
function spansWeekend(start: number, end: number, tz: string): boolean {
  const first = localDate(start, tz);
  const lastDay = localDate(end, tz);
  for (let d = first, i = 0; d < lastDay && i < MAX_RACE_DAYS; d += DAY_MS, i++) {
    if (new Date(d).getUTCDay() === 6) return true;
  }
  return false;
}

const winnerAndSecond = (c: RaceFinishCtx) => {
  const w = byRank(c, 1);
  const s = byRank(c, 2);
  return w && s ? { w: w.final_scored_tokens, s: s.final_scored_tokens } : null;
};

const tally = (pick: (h: Horse) => number | undefined): Check<RaceFinishCtx> => c => pick(c.me) ?? 0;

const IN_RACE = {
  racer: tally(h => h.racer_awards),
  overtake: tally(h => h.overtake_awards),
  pacesetter: tally(h => h.pacesetter_awards),
  stampede: tally(h => h.stampede_awards ?? (h.last_stampede_at ? 1 : 0)),
  'took-the-lead': tally(h => h.lead_take_awards),
  comeback: tally(h => flag(Boolean(h.comeback_awarded))),
  'pulled-away': tally(h => h.pulled_away_awards ?? (h.last_pulled_away_at ? 1 : 0)),
  marathon: tally(h => h.marathon_awards),
  charge: tally(h => h.charge_awards),
};

const RESULTS = {
  'photo-finish': c => {
    const r = winnerAndSecond(c);
    return flag(won(c) && r !== null && r.w < 1.01 * r.s);
  },
  'wire-to-wire': c => flag(won(c) && Boolean(c.me.led_since_warmup)),
  'last-to-first': c => flag(won(c) && (c.me.last_place_ms ?? 0) >= LAST_TO_FIRST_SHARE * raceMs(c)),
  runaway: c => {
    const r = winnerAndSecond(c);
    return flag(won(c) && r !== null && r.w > 0 && r.w >= 2 * r.s);
  },
  bridesmaid: c => flag(c.me.rank === 2),
  'wooden-spoon': c => flag(c.field.length >= 5 && last(c)),
  'snatched-it': c => {
    const at = c.me.last_took_lead_at;
    const cutoff = endMs(c) - 0.05 * (endMs(c) - startMs(c));
    return flag(won(c) && at !== undefined && at >= cutoff);
  },
  'weekend-warrior': c => flag(spansWeekend(startMs(c), endMs(c), c.race.tz)),
  'fashionably-late': c => {
    const mid = startMs(c) + 0.5 * (endMs(c) - startMs(c));
    return flag(Date.parse(c.me.joined_at) >= mid && c.me.rank <= 3);
  },
  'early-bird': c => {
    const mine = Date.parse(c.me.joined_at);
    return flag(c.field.every(h => h.horse_id === c.me.horse_id || Date.parse(h.joined_at) > mine));
  },
  'glass-cannon': c => flag(won(c) && !c.me.equipped_hat),
} satisfies Partial<Record<RaceAchievementId, Check<RaceFinishCtx>>>;

const SECRETS = {
  'secret-1': c => flag(c.me.final_scored_tokens === 0),
  'secret-2': c => flag(c.me.rank_at_half === 1 && last(c) && c.field.length > 1),
  'secret-3': c => {
    const at = c.me.first_scored_at;
    const cutoff = startMs(c) + 0.25 * (endMs(c) - startMs(c));
    return flag(at !== undefined && Date.parse(at) >= cutoff && c.me.rank <= 3);
  },
  'secret-4': c => {
    const ahead = byRank(c, c.me.rank - 1);
    if (!last(c) || !ahead || ahead.final_scored_tokens <= 0) return 0;
    return flag(ahead.final_scored_tokens - c.me.final_scored_tokens <= 0.01 * ahead.final_scored_tokens);
  },
  'secret-5': c => flag(nextStats(c).nemesis_run === 3),
  'secret-6': c => {
    const n = c.field.length;
    return flag(n >= 3 && n % 2 === 1 && c.me.rank === (n + 1) / 2);
  },
  'secret-7': c => flag(won(c) && LONDON_HAT_IDS.has(c.me.equipped_hat?.id ?? '')),
} satisfies Partial<Record<RaceAchievementId, Check<RaceFinishCtx>>>;

const CAREER_ONE_OFFS = {
  'hat-trick': c => flag(nextStats(c).win_streak === 3),
  'podium-run': c => flag(nextStats(c).podium_streak === 5),
} satisfies Partial<Record<RaceAchievementId, Check<RaceFinishCtx>>>;

const LEAGUE = {
  'league-debut': c => flag(Boolean(c.league) && c.stats.league_fixtures === 0),
  'swan-song': c => flag(Boolean(c.league?.final_round) && c.league!.division_rank === 1),
  'giant-killer': c => {
    const reigning = c.league?.reigning_ultimate_user_ids;
    if (!reigning?.length) return 0;
    return flag(c.field.some(h =>
      h.user_id !== c.me.user_id && reigning.includes(h.user_id) && h.rank > c.me.rank));
  },
} satisfies Partial<Record<RaceAchievementId, Check<RaceFinishCtx>>>;

const FAMILY_STAT = { races: 'races', wins: 'wins', podiums: 'podiums', tokens: 'tokens' } as const;

const FAMILY_IDS = [
  'races-1', 'races-10', 'races-50', 'races-100', 'races-500',
  'wins-1', 'wins-5', 'wins-25', 'wins-50', 'wins-100',
  'podiums-1', 'podiums-10', 'podiums-50', 'podiums-100', 'podiums-250',
  'tokens-10m', 'tokens-100m', 'tokens-500m', 'tokens-1b', 'tokens-5b',
] as const satisfies readonly RaceAchievementId[];

// Career families fire on the race that first crosses their target.
const FAMILIES = Object.fromEntries(FAMILY_IDS.map(id => {
  const def = achievementById(id);
  const stat = FAMILY_STAT[def.family as keyof typeof FAMILY_STAT];
  const check: Check<RaceFinishCtx> = c => flag(c.stats[stat] < def.target! && def.target! <= nextStats(c)[stat]);
  return [id, check];
})) as Record<(typeof FAMILY_IDS)[number], Check<RaceFinishCtx>>;

export const RACE_CHECKS: Record<RaceAchievementId, Check<RaceFinishCtx>> = {
  ...IN_RACE, ...RESULTS, ...SECRETS, ...CAREER_ONE_OFFS, ...LEAGUE, ...FAMILIES,
};

// Counts this race only; callers guarantee it is a valid race.
export function nextStats(c: RaceFinishCtx): AchStats {
  const { stats, me } = c;
  const ahead = byRank(c, me.rank - 1);
  const behind = ahead && ahead.user_id !== me.user_id ? ahead.user_id : null;
  const run = behind ? (stats.nemesis_user_id === behind ? stats.nemesis_run + 1 : 1) : 0;
  return {
    ...stats,
    races: stats.races + 1,
    wins: stats.wins + flag(me.rank === 1),
    podiums: stats.podiums + flag(me.rank <= 3),
    tokens: stats.tokens + me.final_scored_tokens,
    win_streak: me.rank === 1 ? stats.win_streak + 1 : 0,
    podium_streak: me.rank <= 3 ? stats.podium_streak + 1 : 0,
    league_fixtures: stats.league_fixtures + flag(Boolean(c.league)),
    nemesis_user_id: behind,
    nemesis_run: run,
  };
}
