import { describe, it, expect, afterEach, vi } from 'vitest';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { handler as createOrgHandler } from '../../src/handlers/create-organisation.js';
import { handler as tick, JOBS } from '../../src/handlers/tick.js';
import { putSchedule } from '../../src/db/schedules.js';
import { putRaceSettings } from '../../src/db/race-settings.js';
import { listRacesByOrgId } from '../../src/db/races.js';
import { setOrgSlack, getOrganisationByName } from '../../src/db/organisations.js';
import { putStableHorse } from '../../src/db/stable.js';
import { updateUserDisplayName } from '../../src/db/users.js';
import { makeUser, type TestUser } from '../helpers/auth-helper.js';
import type { RaceSchedule, OrgSlackDigest, StableHorse } from '@token-derby/shared';
import { CURRENT_CLI_VERSION } from '../helpers/cli-version.js';

const slackPost = vi.fn(async (..._a: any[]) => ({ ok: true }));
vi.mock('../../src/lib/slack/client.js', () => ({ postSlackMessage: (...a: any[]) => slackPost(...a) }));

const runTick = () => tick();

async function createOrg(user: TestUser, name: string): Promise<string> {
  const ev: APIGatewayProxyEventV2 = {
    version: '2.0', routeKey: 'POST /organisations', rawPath: '/organisations', rawQueryString: '',
    headers: { 'content-type': 'application/json', 'x-cli-version': CURRENT_CLI_VERSION, 'x-user-id': user.user_id, 'x-user-token': user.secret_token },
    requestContext: {} as any, body: JSON.stringify({ name }), isBase64Encoded: false,
  };
  const res: any = await createOrgHandler(ev);
  if (res.statusCode !== 200) throw new Error(`create-org failed: ${res.body}`);
  return JSON.parse(res.body).org_id;
}

function baseSchedule(org_id: string): RaceSchedule {
  return {
    org_id, weekdays: [1, 2, 3, 4, 5], start_local: '09:00', end_local: '17:30', tz: 'UTC',
    created_at: '2024-07-01T00:00:00.000Z', creator_user_id: 'u1', creator_user_name: 'Alice',
  };
}

function digestConfig(digest: OrgSlackDigest) {
  return {
    bot_token: 'xoxb-secret', channel_id: 'C1',
    messages: { race_created: false, race_ended: false, league_season_ended: false, weekly_digest: true, release_published: false },
    digest,
  };
}

afterEach(() => { vi.useRealTimers(); slackPost.mockClear(); });

describe('tick: schedules', () => {
  it('creates the day race inside the window and is idempotent', async () => {
    const user = await makeUser('TickOwn');
    const org_id = await createOrg(user, 'TickOrg1');
    await putSchedule(baseSchedule(org_id));

    // 2024-07-01 is a Monday; 10:00 UTC is inside 09:00–17:30.
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2024-07-01T10:00:00Z'));

    await runTick();
    let races = await listRacesByOrgId(org_id);
    expect(races.length).toBe(1);
    expect(races[0]!.start_time).toBe('2024-07-01T09:00:00.000Z');
    expect(races[0]!.end_time).toBe('2024-07-01T17:30:00.000Z');
    expect(races[0]!.creator_user_name).toBe('Alice');
    expect(races[0]!.org_id).toBe(org_id);

    // Same minute again -> claim marker prevents a duplicate.
    await runTick();
    races = await listRacesByOrgId(org_id);
    expect(races.length).toBe(1);
  });

  it('stamps the creator name current at materialisation, not at schedule creation', async () => {
    const user = await makeUser('TickRenameBef');
    const org_id = await createOrg(user, 'TickRename');
    await putSchedule({
      ...baseSchedule(org_id),
      creator_user_id: user.user_id,
      creator_user_name: 'TickRenameBef',
    });

    await updateUserDisplayName(user.user_id, 'TickRenameAft');

    vi.useFakeTimers();
    vi.setSystemTime(new Date('2024-07-01T10:00:00Z'));
    await runTick();

    const races = await listRacesByOrgId(org_id);
    expect(races.length).toBe(1);
    expect(races[0]!.creator_user_name).toBe('TickRenameAft');
  });

  it('falls back to the schedule\'s stored name when the creator has no user row', async () => {
    const user = await makeUser('TickFallback');
    const org_id = await createOrg(user, 'TickFallbk');
    // baseSchedule's creator_user_id 'u1' has no USER# row.
    await putSchedule(baseSchedule(org_id));

    vi.useFakeTimers();
    vi.setSystemTime(new Date('2024-07-01T10:00:00Z'));
    await runTick();

    const races = await listRacesByOrgId(org_id);
    expect(races[0]!.creator_user_name).toBe('Alice');
  });

  it('does nothing before the window opens', async () => {
    const user = await makeUser('TickEarly');
    const org_id = await createOrg(user, 'TickEarly1');
    await putSchedule(baseSchedule(org_id));

    vi.useFakeTimers();
    vi.setSystemTime(new Date('2024-07-01T08:00:00Z')); // before 09:00

    await runTick();
    expect((await listRacesByOrgId(org_id)).length).toBe(0);
  });

  it('does nothing on an inactive weekday', async () => {
    const user = await makeUser('TickSat');
    const org_id = await createOrg(user, 'TickSat1');
    await putSchedule(baseSchedule(org_id)); // weekdays Mon–Fri

    vi.useFakeTimers();
    vi.setSystemTime(new Date('2024-07-06T10:00:00Z')); // 2024-07-06 is a Saturday

    await runTick();
    expect((await listRacesByOrgId(org_id)).length).toBe(0);
  });

  it("stamps the org's modifier configuration onto the created race", async () => {
    const user = await makeUser('TickStamina');
    const org_id = await createOrg(user, 'TickStamOrg');
    await putSchedule(baseSchedule(org_id));
    // A schedule carries no mechanics of its own: the org's race settings are
    // the single answer for every race it creates, scheduled or otherwise.
    await putRaceSettings({
      org_id,
      modifiers: { stamina: { enabled: true, params: { drain_per_min: 7 } } },
      updated_at: new Date().toISOString(),
      updated_by_user_id: user.user_id,
    });

    vi.useFakeTimers();
    vi.setSystemTime(new Date('2024-07-01T10:00:00Z'));
    await runTick();

    const races = await listRacesByOrgId(org_id);
    expect(races.length).toBe(1);
    expect(races[0]!.modifiers).toEqual({ stamina: { enabled: true, params: { drain_per_min: 7 } } });
  });

  it('creates a race with no mechanics when the org has configured none', async () => {
    const user = await makeUser('TickNoStamina');
    const org_id = await createOrg(user, 'TickNoStamOr');
    await putSchedule(baseSchedule(org_id));

    vi.useFakeTimers();
    vi.setSystemTime(new Date('2024-07-01T10:00:00Z'));
    await runTick();

    const races = await listRacesByOrgId(org_id);
    expect(races.length).toBe(1);
    expect(races[0]!.modifiers).toBeUndefined();
  });

  it('isolates failures: a bad schedule does not block a good one', async () => {
    const badUser = await makeUser('TickBad');
    const badOrg = await createOrg(badUser, 'TickBadOrg');
    // Invalid IANA tz stored directly (bypasses handler validation) -> the tz
    // helpers throw for this schedule, exercising the per-schedule try/catch.
    await putSchedule({ ...baseSchedule(badOrg), tz: 'Not/AZone' });

    const goodUser = await makeUser('TickGood');
    const goodOrg = await createOrg(goodUser, 'TickGoodOrg');
    await putSchedule(baseSchedule(goodOrg)); // tz UTC, Mon–Fri 09:00–17:30

    // Monday 10:00 UTC — inside the good schedule's window.
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2024-07-01T10:00:00Z'));

    await runTick();

    // Bad schedule created nothing; good schedule still materialised its race.
    expect((await listRacesByOrgId(badOrg)).length).toBe(0);
    expect((await listRacesByOrgId(goodOrg)).length).toBe(1);
  });

  describe('weekly slack digest', () => {
    it('posts once when weekday+time match and a re-tick does not double-post', async () => {
      const owner = await makeUser('TickDigestOwn');
      const org_id = await createOrg(owner, 'TickDigOrg1');
      const org = await getOrganisationByName('TickDigOrg1');
      await setOrgSlack(org_id, digestConfig({ weekday: 1, time_local: '09:00', tz: 'UTC' })); // Monday 09:00 UTC
      await putStableHorse(owner.user_id, {
        stable_horse_id: 'h-digest', name: 'DigestHorse',
        colors: { body: '#1', mane: '#2', tail: '#3', saddle: '#4' },
        created_at: new Date().toISOString(), xp: 10,
      } as StableHorse);
      expect(org).toBeTruthy();

      // 2024-07-01 is a Monday; 10:00 UTC is past the 09:00 digest time.
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2024-07-01T10:00:00Z'));

      await runTick();
      expect(slackPost).toHaveBeenCalledTimes(1);

      // Re-tick same minute: markDigestSent claim prevents a second post.
      await runTick();
      expect(slackPost).toHaveBeenCalledTimes(1);
    });

    it('does not post on the wrong weekday', async () => {
      const owner = await makeUser('TickDigestWkday');
      const org_id = await createOrg(owner, 'TickDigOrg2');
      await setOrgSlack(org_id, digestConfig({ weekday: 2, time_local: '09:00', tz: 'UTC' })); // Tuesday
      await putStableHorse(owner.user_id, {
        stable_horse_id: 'h-digest2', name: 'DigestHorse2',
        colors: { body: '#1', mane: '#2', tail: '#3', saddle: '#4' },
        created_at: new Date().toISOString(), xp: 10,
      } as StableHorse);

      // 2024-07-01 is a Monday, not the configured Tuesday.
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2024-07-01T10:00:00Z'));

      await runTick();
      expect(slackPost).not.toHaveBeenCalled();
    });

    it('does not post before the digest time is reached', async () => {
      const owner = await makeUser('TickDigestEarly');
      const org_id = await createOrg(owner, 'TickDigOrg3');
      await setOrgSlack(org_id, digestConfig({ weekday: 1, time_local: '11:00', tz: 'UTC' })); // later than now
      await putStableHorse(owner.user_id, {
        stable_horse_id: 'h-digest3', name: 'DigestHorse3',
        colors: { body: '#1', mane: '#2', tail: '#3', saddle: '#4' },
        created_at: new Date().toISOString(), xp: 10,
      } as StableHorse);

      // 2024-07-01 10:00 UTC is before the 11:00 digest time.
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2024-07-01T10:00:00Z'));

      await runTick();
      expect(slackPost).not.toHaveBeenCalled();
    });
  });
});

describe('tick: job runner', () => {
  afterEach(() => { vi.restoreAllMocks(); });

  it('registers the schedules, leagues, digests and markets jobs, which run concurrently', () => {
    expect(JOBS.map((j) => j.name)).toEqual(['schedules', 'leagues', 'digests', 'markets']);
  });

  it('a failing job does not stop the jobs after it', async () => {
    const schedules = JOBS.find((j) => j.name === 'schedules')!;
    const markets = JOBS.find((j) => j.name === 'markets')!;
    vi.spyOn(schedules, 'run').mockRejectedValue(new Error('boom'));
    const marketsRun = vi.spyOn(markets, 'run').mockResolvedValue();
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});

    await runTick();

    expect(marketsRun).toHaveBeenCalledTimes(1);
    expect(logged).toHaveBeenCalledWith('tick job failed', { job: 'schedules', error: 'boom' });
  });
});
