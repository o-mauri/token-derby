import { materialiseSchedules } from '../tick/schedules.js';
import { materialiseLeagueFixtures } from '../tick/leagues.js';
import { sendWeeklyDigests } from '../tick/digests.js';
import { priceLiveMarkets } from '../tick/markets.js';

export type TickJob = { name: string; run: (now: Date) => Promise<void> };

// Fired every minute by EventBridge. Every job must be safe to run twice or to
// miss a minute: a redeploy can do either.
export const JOBS: readonly TickJob[] = [
  { name: 'schedules', run: materialiseSchedules },
  { name: 'leagues', run: materialiseLeagueFixtures },
  { name: 'digests', run: sendWeeklyDigests },
  { name: 'markets', run: priceLiveMarkets },
];

// Jobs run side by side, so a failing or slow one never holds up the rest.
export const handler = async (): Promise<void> => {
  const now = new Date();
  await Promise.all(JOBS.map(async (job) => {
    try {
      await job.run(now);
    } catch (e) {
      console.error('tick job failed', { job: job.name, error: e instanceof Error ? e.message : String(e) });
    }
  }));
};
