import { listOrgsWithSlackDigest, markDigestSent } from '../db/organisations.js';
import { isoWeekdayInTz, localDateInTz, localDateTimeToUtcMs } from '../lib/tz.js';
import { buildOrgLeaderboard } from '../lib/org-leaderboard.js';
import { sendOrgDigest } from '../lib/slack/send.js';

// Weekly Slack digests. Same at-most-once, weekday/time-gated shape as the schedule loop.
export async function sendWeeklyDigests(now: Date): Promise<void> {
  const nowMs = now.getTime();
  const digestOrgs = await listOrgsWithSlackDigest();
  for (const org of digestOrgs) {
    try {
      const d = org.slack?.digest;
      if (!org.slack?.messages.weekly_digest || !d) continue;
      const localDate = localDateInTz(now, d.tz);
      if (org.slack.digest_last_sent_date === localDate) continue;
      if (isoWeekdayInTz(now, d.tz) !== d.weekday) continue;
      const dueMs = localDateTimeToUtcMs(localDate, d.time_local, d.tz);
      if (nowMs < dueMs) continue;

      const claimed = await markDigestSent(org.org_id, localDate);
      if (!claimed) continue;

      const leaderboard = await buildOrgLeaderboard(org);
      if (leaderboard.horses.length === 0) {
        console.log('digest: org has no horses, skipping', { org_id: org.org_id });
        continue;
      }
      await sendOrgDigest(org, leaderboard);
      console.log('weekly digest sent', { org_id: org.org_id, localDate });
    } catch (e) {
      console.warn('digest tick error', { org_id: org.org_id, error: e instanceof Error ? e.message : String(e) });
    }
  }
}
