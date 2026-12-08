import type { ApiHandler } from '../lib/http.js';
import type { HeartbeatRequest, HeartbeatResponse } from '@token-derby/shared';
import { minorMatches, MIDRACE_THRESHOLDS, MODEL_FAMILIES, scoreTick, scoredOf, totalFor, zeroPerFamily, type ModelFamily } from '@token-derby/shared';
import { getRaceByJoinCode } from '../db/races.js';
import { getHorseForHeartbeat, applyHeartbeatDelta, listHorses } from '../db/horses.js';
import { adjustSeriesPoint, appendSeriesPoint } from '../db/series.js';
import { evaluateAchievements } from '../lib/evaluate-achievements.js';
import { computeStatus, timeLeftSeconds } from '../lib/status.js';
import { resolveHeartbeatDelta, capBeat, MAX_RAW_TOKENS_PER_BEAT } from '../lib/heartbeat-delta.js';
import { nextLedgerBase, reconcileLedger, resolveLedger } from '../lib/heartbeat-ledger.js';
import { rankHorses } from '../lib/rank-horses.js';
import { finaliseRace } from '../lib/finalise-race.js';
import { ok, err, parseJson } from '../lib/http.js';
import { readCliVersion, meetsMinimumCliVersion, sendsLedger, versionMismatchMessage } from '../lib/version.js';

export const handler: ApiHandler = async (event) => {
  const join_code = event.pathParameters?.join_code;
  const horse_id = event.pathParameters?.horse_id;
  if (!join_code || !horse_id) return err('BAD_REQUEST', 'path params required');

  const caller_version = readCliVersion(event);
  if (!caller_version || !meetsMinimumCliVersion(caller_version)) {
    return err('VERSION_MISMATCH', versionMismatchMessage());
  }

  const auth = event.headers?.authorization ?? event.headers?.Authorization;
  const token = auth?.startsWith('Bearer ') ? auth.slice(7) : null;
  if (!token) return err('INVALID_TOKEN', 'Authorization: Bearer required');

  const body = parseJson<HeartbeatRequest>(event.body);
  if (!body || typeof body.seq !== 'number' || !Number.isFinite(body.seq) || body.seq < 1) {
    return err('BAD_REQUEST', 'seq (>=1) required');
  }

  let race = await getRaceByJoinCode(join_code);
  if (!race) return err('RACE_NOT_FOUND', `No race with join code ${join_code}`);

  if (race.cli_version) {
    const cli_version = readCliVersion(event);
    if (!minorMatches(cli_version, race.cli_version)) {
      return err(
        'VERSION_MISMATCH',
        `Race requires token-derby v${race.cli_version}. ` +
          `Install: npm i -g @mauricode/token-derby@~${race.cli_version}`,
      );
    }
  }

  const horse = await getHorseForHeartbeat(race.race_id, horse_id, token);
  if (!horse) return err('INVALID_TOKEN', 'heartbeat token does not match');

  const resolved = resolveHeartbeatDelta(body);
  if (resolved === null) {
    return err('BAD_REQUEST', 'components or delta (>=0) required');
  }

  const now = new Date();
  const race_status = computeStatus(race, now);

  let horses;
  let effectiveLastSeq = horse.last_seq;
  if (race_status === 'finished' && !race.ended_at) {
    const result = await finaliseRace(race, now);
    race = result.race;
    horses = result.horses;
  } else if (race_status !== 'finished') {
    const prevTokens = horse.current_tokens;
    const elapsedMs = (() => {
      const prevMs = Date.parse(horse.last_heartbeat);
      return Number.isFinite(prevMs) ? now.getTime() - prevMs : 0;
    })();
    // Nothing scores before the gun. The CLI already holds its anchors still until
    // then, so this only stops a client that doesn't from banking a head start. The
    // beat still lands, or last_heartbeat would be stale when the race goes live and
    // the first live beat would count the whole wait as elapsed time.
    const beforeStart = race_status === 'pending';
    const claimed = beforeStart ? { total: 0, components: zeroPerFamily() } : resolved;
    if (beforeStart && resolved.total > 0) {
      console.warn('heartbeat claimed tokens before the race started', {
        race_id: race.race_id, horse_id, seq: body.seq, cli_version: caller_version, claimed: resolved.total,
      });
    }
    // A sanity cap only: anything one beat claims above it is thrown away and logged.
    const capped = capBeat(claimed);
    if (capped.discarded > 0) {
      console.warn('heartbeat over per-beat cap', {
        race_id: race.race_id, horse_id, seq: body.seq, cli_version: caller_version,
        claimed: resolved.total, applied: capped.total, discarded: capped.discarded,
      });
    }
    const applied = capped.total;
    const appliedComponents = capped.components;

    // The CLI restates its previous beat and its running total. Whatever the server
    // holds that it does not (a call that did not come from it), or the reverse, is
    // corrected here, in the same write as this beat. Before the gun nothing is
    // applied, so there is nothing to check.
    // An older CLI sends no ledger, so it is neither checked nor given a base. From
    // the version that does, a beat without a usable `previous` is a process's first,
    // and the check starts from it.
    const checksLedger = sendsLedger(caller_version);
    const ledger = checksLedger ? resolveLedger(body.previous, horse.last_seq) : null;
    const modelTokensBefore = hasFamilyKeys(horse.model_tokens) ? horse.model_tokens! : zeroPerFamily();
    const { drift, fix } = reconcileLedger({
      ledger: beforeStart ? null : ledger,
      modelTokens: modelTokensBefore,
      ledgerBase: horse.ledger_base,
      // One request adds no more than the sanity cap, whichever way the tokens arrive.
      headroom: MAX_RAW_TOKENS_PER_BEAT - applied,
    });
    const fixTotal = totalFor(fix);
    const corrected = MODEL_FAMILIES.some(family => fix[family] !== 0);

    const allHorsesBefore = await listHorses(race.race_id);
    const scoring = scoreTick({
      delta: applied,
      components: appliedComponents,
      dt_ms: elapsedMs,
      now_ms: now.getTime(),
      race,
      modifier_states: horse.modifier_states ?? {},
      // The field as it was BEFORE this beat: a modifier's view of the race
      // necessarily lags one beat, since rank depends on what it returns.
      horse: { ...horse, horse_id, joined_at: ownJoinedAt(allHorsesBefore, horse_id) },
      field: allHorsesBefore,
    });
    const scoredApplied = scoring.scored_delta;
    // A correction is not work done this beat, so it earns no XP and triggers no
    // achievement. It scales by the horse's own scored-to-raw ratio.
    const scoredRatio = horse.current_tokens > 0 ? scoredOf(horse) / horse.current_tokens : 1;
    const scoredAfterBeat = scoredOf(horse) + scoredApplied;
    const scoredFix = Math.max(-scoredAfterBeat, Math.round(fixTotal * scoredRatio));
    const newTokens = prevTokens + applied + fixTotal;
    const newScored = scoredAfterBeat + scoredFix;

    // Project the per-model split forward too, or the response would report the
    // split one beat behind the total it is supposed to add up to.
    const prevModelTokens = horse.model_tokens ?? zeroPerFamily();
    const newModelTokens = Object.fromEntries(
      MODEL_FAMILIES.map(k => [k, (prevModelTokens[k] ?? 0) + appliedComponents[k] + fix[k]]),
    ) as Record<ModelFamily, number>;
    const updatedHorses = allHorsesBefore.map(h =>
      h.horse_id === horse_id
        ? {
            ...h,
            current_tokens: newTokens,
            scored_tokens: newScored,
            modifier_states: scoring.modifier_states,
            model_tokens: newModelTokens,
          }
        : h,
    );
    const ranked = rankHorses(updatedHorses);
    const ownRanked = ranked.find(h => h.horse_id === horse_id)!;
    const second = ranked.find(h => h.rank === 2);
    const lastHeartbeatRaw = horse.last_heartbeat ? new Date(horse.last_heartbeat).getTime() : NaN;
    const lastHeartbeatMs = Number.isNaN(lastHeartbeatRaw) ? now.getTime() : lastHeartbeatRaw;
    const startMs = new Date(race.start_time).getTime();
    const endMs = new Date(race.end_time).getTime();
    const warmUpEnd = startMs + (endMs - startMs) * MIDRACE_THRESHOLDS.warm_up_fraction;
    const evalResult = evaluateAchievements({
      prev: {
        live_xp: horse.live_xp,
        last_rank: horse.last_rank,
        racer_streak_ms: horse.racer_streak_ms,
        racer_awards: horse.racer_awards,
        pacesetter_streak_ms: horse.pacesetter_streak_ms,
        pacesetter_awards: horse.pacesetter_awards,
        overtake_awards: horse.overtake_awards,
        lead_take_awards: horse.lead_take_awards,
        last_stampede_at: horse.last_stampede_at,
        was_in_last: horse.was_in_last,
        comeback_awarded: horse.comeback_awarded,
        last_gap_in_1st: horse.last_gap_in_1st,
        last_pulled_away_at: horse.last_pulled_away_at,
        recent_events: horse.recent_events,
        marathon_streak_ms: horse.marathon_streak_ms,
        marathon_awards: horse.marathon_awards,
        charge_awards: horse.charge_awards,
        stampede_awards: horse.stampede_awards,
        pulled_away_awards: horse.pulled_away_awards,
        led_since_warmup: horse.led_since_warmup,
        last_took_lead_at: horse.last_took_lead_at,
        rank_at_half: horse.rank_at_half,
        last_place_ms: horse.last_place_ms,
      },
      now_ms: now.getTime(),
      last_heartbeat_at_ms: lastHeartbeatMs,
      scored_tokens: scoredAfterBeat,
      prev_scored_tokens: scoredOf(horse),
      new_rank: ownRanked.rank,
      total_horses: ranked.length,
      second_place_tokens: second ? scoredOf(second) : null,
      warm_up_active: now.getTime() < warmUpEnd,
      race_start_ms: startMs,
      race_end_ms: endMs,
    });

    const didApply = await applyHeartbeatDelta({
      race_id: race.race_id, horse_id, seq: body.seq, applied: applied + fixTotal, scored_applied: scoredApplied + scoredFix,
      modifier_states: scoring.modifier_states, last_heartbeat: now.toISOString(), state: evalResult.next,
      components: Object.fromEntries(MODEL_FAMILIES.map(k => [k, appliedComponents[k] + fix[k]])) as Record<ModelFamily, number>,
      // A row still in the older harness-key spelling is carried across by this very
      // write, so the totals projected here are short by whatever it holds. A base
      // taken from them would read that as drift on the next beat, so it waits.
      ...(checksLedger && hasFamilyKeys(horse.model_tokens)
        ? { ledger_base: nextLedgerBase({ modelTokensAfter: newModelTokens, ledger, claimed: resolved.components }) }
        : {}),
      ...(applied > 0 ? { scored_at: now.toISOString() } : {}),
      needsSeed: horse.scored_tokens === undefined || !hasFamilyKeys(horse.model_tokens),
      ...(horse.model_tokens && !hasFamilyKeys(horse.model_tokens) ? { legacyModelTokens: horse.model_tokens } : {}),
    });

    if (didApply) {
      if (corrected && ledger) {
        console.warn('heartbeat ledger corrected', {
          race_id: race.race_id, horse_id, seq: body.seq, cli_version: caller_version, previous_seq: ledger.seq,
          drift, applied_fix: fix, scored_fix: scoredFix,
        });
        await adjustSeriesPoint(race.race_id, horse_id, ledger.seq, { d: fixTotal, s: scoredFix, now: now.getTime() });
      }
      if (applied > 0) {
        // `s` only when a mechanic changed the beat: on a race running none it
        // would repeat `d` on every point, for every horse, forever.
        await appendSeriesPoint(race.race_id, horse_id, body.seq, {
          t: now.getTime(),
          d: applied,
          ...(scoredApplied !== applied ? { s: scoredApplied } : {}),
        });
      }
      effectiveLastSeq = body.seq;
      horses = updatedHorses.map(h =>
        h.horse_id === horse_id
          ? {
              ...h,
              current_tokens: newTokens,
              scored_tokens: newScored,
              modifier_states: scoring.modifier_states,
              last_seq: body.seq,
              live_xp: evalResult.next.live_xp,
              last_rank: evalResult.next.last_rank,
              racer_streak_ms: evalResult.next.racer_streak_ms,
              racer_awards: evalResult.next.racer_awards,
              pacesetter_streak_ms: evalResult.next.pacesetter_streak_ms,
              pacesetter_awards: evalResult.next.pacesetter_awards,
              overtake_awards: evalResult.next.overtake_awards,
              lead_take_awards: evalResult.next.lead_take_awards,
              last_stampede_at: evalResult.next.last_stampede_at,
              was_in_last: evalResult.next.was_in_last,
              comeback_awarded: evalResult.next.comeback_awarded,
              last_gap_in_1st: evalResult.next.last_gap_in_1st,
              last_pulled_away_at: evalResult.next.last_pulled_away_at,
              recent_events: evalResult.next.recent_events,
              marathon_streak_ms: evalResult.next.marathon_streak_ms,
              marathon_awards: evalResult.next.marathon_awards,
              charge_awards: evalResult.next.charge_awards,
              stampede_awards: evalResult.next.stampede_awards,
              pulled_away_awards: evalResult.next.pulled_away_awards,
              led_since_warmup: evalResult.next.led_since_warmup,
              last_took_lead_at: evalResult.next.last_took_lead_at,
              rank_at_half: evalResult.next.rank_at_half,
              last_place_ms: evalResult.next.last_place_ms,
            }
          : h,
      );
    } else {
      effectiveLastSeq = horse.last_seq;
      horses = await listHorses(race.race_id);
    }
  } else {
    // Race was already finished before this call — no live update happened.
    horses = await listHorses(race.race_id);
  }

  const response: HeartbeatResponse = {
    race_status,
    server_time: now.toISOString(),
    time_left_seconds: timeLeftSeconds(race, now),
    horses: rankHorses(horses),
    race,
    last_seq: effectiveLastSeq,
  };
  return ok(response);
};

/** Whether a stored map already uses family keys rather than the old harness ones. */
function hasFamilyKeys(map: Record<string, number> | undefined): boolean {
  return map !== undefined && MODEL_FAMILIES.every(f => typeof map[f] === 'number');
}

/** A horse's join time, the tie-break every rank comparison falls back to. */
function ownJoinedAt(field: Array<{ horse_id: string; joined_at: string }>, horse_id: string): string {
  return field.find(h => h.horse_id === horse_id)?.joined_at ?? '';
}
