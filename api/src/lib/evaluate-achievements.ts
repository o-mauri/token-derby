import type { RecentEvent } from '@token-derby/shared';
import { MIDRACE_XP, MIDRACE_CAPS, MIDRACE_THRESHOLDS } from '@token-derby/shared';

export type AchievementState = {
  live_xp: number;
  last_rank: number | undefined;
  racer_streak_ms: number;
  racer_awards: number;
  pacesetter_streak_ms: number;
  pacesetter_awards: number;
  overtake_awards: number;
  lead_take_awards: number;
  last_stampede_at: number | undefined;
  was_in_last: boolean;
  comeback_awarded: boolean;
  last_gap_in_1st: number | undefined;
  last_pulled_away_at: number | undefined;
  recent_events: RecentEvent[];
  marathon_streak_ms: number;
  marathon_awards: number;
  charge_awards: number;
  stampede_awards: number;
  pulled_away_awards: number;
  led_since_warmup: boolean | undefined;
  last_took_lead_at: number | undefined;
  rank_at_half: number | undefined;
  last_place_ms: number;
};

export type EvaluateInput = {
  prev: AchievementState;
  now_ms: number;
  last_heartbeat_at_ms: number;
  // Scored distance, not raw tokens: every threshold here is about race
  // position, so it must move with what the horse is actually ranked by.
  scored_tokens: number;
  prev_scored_tokens: number;
  new_rank: number;
  total_horses: number;
  second_place_tokens: number | null;
  warm_up_active: boolean;
  race_start_ms: number;
  race_end_ms: number;
};

export type EvaluateOutput = {
  next: AchievementState;
  xp_delta: number;
  events_this_tick: RecentEvent[];
};

export function evaluateAchievements(inp: EvaluateInput): EvaluateOutput {
  if (inp.warm_up_active) {
    return { next: inp.prev, xp_delta: 0, events_this_tick: [] };
  }

  const next: AchievementState = { ...inp.prev, recent_events: [...inp.prev.recent_events] };
  const events: RecentEvent[] = [];
  let xpDelta = 0;

  const dt = Math.max(0, inp.now_ms - inp.last_heartbeat_at_ms);

  // Racer!
  next.racer_streak_ms = inp.prev.racer_streak_ms + Math.min(dt, MIDRACE_THRESHOLDS.racer_dt_cap_ms);
  if (next.racer_streak_ms >= MIDRACE_THRESHOLDS.streak_hour_ms) {
    if (next.racer_awards < MIDRACE_CAPS.racer_awards) {
      const event: RecentEvent = { at: inp.now_ms, name: 'Racer!', xp: MIDRACE_XP.racer };
      events.push(event);
      next.recent_events.push(event);
      xpDelta += MIDRACE_XP.racer;
      next.racer_awards += 1;
    }
    next.racer_streak_ms = 0;
  }

  // Marathon — own streak, reset by a gap longer than the Racer! tick cap.
  next.marathon_streak_ms = dt > MIDRACE_THRESHOLDS.racer_dt_cap_ms ? 0 : inp.prev.marathon_streak_ms + dt;
  if (next.marathon_streak_ms >= MIDRACE_THRESHOLDS.marathon_ms) {
    if (next.marathon_awards < MIDRACE_CAPS.marathon_awards) {
      const event: RecentEvent = { at: inp.now_ms, name: 'Marathon', xp: MIDRACE_XP.marathon };
      events.push(event);
      next.recent_events.push(event);
      xpDelta += MIDRACE_XP.marathon;
      next.marathon_awards += 1;
    }
    next.marathon_streak_ms = 0;
  }

  // Took the lead! — must run before Overtake!; consumes the 2->1 step.
  const prevRank = inp.prev.last_rank;
  let leadTook = false;
  const tookLead = prevRank !== undefined && prevRank > 1 && inp.new_rank === 1;
  // Snatched It needs every lead-take, even after the toast/XP cap.
  if (tookLead) next.last_took_lead_at = inp.now_ms;
  if (tookLead && next.lead_take_awards < MIDRACE_CAPS.lead_take_awards) {
    const event: RecentEvent = { at: inp.now_ms, name: 'Took the lead!', xp: MIDRACE_XP.took_lead };
    events.push(event);
    next.recent_events.push(event);
    xpDelta += MIDRACE_XP.took_lead;
    next.lead_take_awards += 1;
    leadTook = true;
  }

  // Overtake! — positions climbed since last tick, minus the 2->1 step if leadTook.
  if (prevRank !== undefined) {
    const positionsClimbed = Math.max(0, prevRank - inp.new_rank);
    const countable = Math.max(0, positionsClimbed - (leadTook ? 1 : 0));
    if (
      positionsClimbed >= MIDRACE_THRESHOLDS.charge_places &&
      next.charge_awards < MIDRACE_CAPS.charge_awards
    ) {
      const event: RecentEvent = { at: inp.now_ms, name: 'Charge!', xp: MIDRACE_XP.charge };
      events.push(event);
      next.recent_events.push(event);
      xpDelta += MIDRACE_XP.charge;
      next.charge_awards += 1;
    }
    const slots = MIDRACE_CAPS.overtake_awards - next.overtake_awards;
    const overtakes = Math.min(countable, slots);
    if (overtakes > 0) {
      const xp = MIDRACE_XP.overtake * overtakes;
      const event: RecentEvent = { at: inp.now_ms, name: 'Overtake!', xp };
      events.push(event);
      next.recent_events.push(event);
      xpDelta += xp;
      next.overtake_awards += overtakes;
    }
  }

  // Pacesetter! — continuous time in 1st.
  if (inp.new_rank === 1) {
    next.pacesetter_streak_ms = leadTook
      ? dt
      : inp.prev.pacesetter_streak_ms + dt;
    if (next.pacesetter_streak_ms >= MIDRACE_THRESHOLDS.streak_hour_ms) {
      if (next.pacesetter_awards < MIDRACE_CAPS.pacesetter_awards) {
        const event: RecentEvent = { at: inp.now_ms, name: 'Pacesetter!', xp: MIDRACE_XP.pacesetter };
        events.push(event);
        next.recent_events.push(event);
        xpDelta += MIDRACE_XP.pacesetter;
        next.pacesetter_awards += 1;
      }
      next.pacesetter_streak_ms = 0;
    }
  } else {
    next.pacesetter_streak_ms = 0;
  }

  // Stampede! — token gain >= 70,000 since previous tick + 2h cooldown.
  const tokenGain = inp.scored_tokens - inp.prev_scored_tokens;
  const stampedeOk =
    inp.prev.last_stampede_at === undefined ||
    inp.now_ms - inp.prev.last_stampede_at >= MIDRACE_THRESHOLDS.stampede_cooldown_ms;
  if (tokenGain >= MIDRACE_THRESHOLDS.stampede_tokens && stampedeOk) {
    const event: RecentEvent = { at: inp.now_ms, name: 'Stampede!', xp: MIDRACE_XP.stampede };
    events.push(event);
    next.recent_events.push(event);
    xpDelta += MIDRACE_XP.stampede;
    next.last_stampede_at = inp.now_ms;
    next.stampede_awards += 1;
  }

  // Comeback! — was-in-last + currently in top half. Solo race excluded.
  if (inp.total_horses >= 2) {
    if (inp.new_rank === inp.total_horses) {
      next.was_in_last = true;
      next.last_place_ms = (inp.prev.last_place_ms ?? 0) + dt;
    }
    const topHalf = Math.ceil(inp.total_horses / 2);
    if (next.was_in_last && !next.comeback_awarded && inp.new_rank <= topHalf) {
      const event: RecentEvent = { at: inp.now_ms, name: 'Comeback!', xp: MIDRACE_XP.comeback };
      events.push(event);
      next.recent_events.push(event);
      xpDelta += MIDRACE_XP.comeback;
      next.comeback_awarded = true;
    }
  }

  // Pulled Away! — gap-over-2nd growth >= 50,000 since previous tick in 1st + 2h cooldown.
  if (inp.new_rank === 1) {
    const second = inp.second_place_tokens ?? inp.scored_tokens;
    const gap = inp.scored_tokens - second;
    if (inp.prev.last_gap_in_1st !== undefined) {
      const growth = gap - inp.prev.last_gap_in_1st;
      const cooldownOk =
        inp.prev.last_pulled_away_at === undefined ||
        inp.now_ms - inp.prev.last_pulled_away_at >= MIDRACE_THRESHOLDS.pulled_away_cooldown_ms;
      if (growth >= MIDRACE_THRESHOLDS.pulled_away_gap && cooldownOk) {
        const event: RecentEvent = { at: inp.now_ms, name: 'Pulled Away!', xp: MIDRACE_XP.pulled_away };
        events.push(event);
        next.recent_events.push(event);
        xpDelta += MIDRACE_XP.pulled_away;
        next.last_pulled_away_at = inp.now_ms;
        next.pulled_away_awards += 1;
      }
    }
    next.last_gap_in_1st = gap;
  } else {
    next.last_gap_in_1st = undefined;
  }

  // Led continuously since warm-up ended: decided on the first live beat, then only ever lost.
  if (inp.prev.led_since_warmup === undefined) next.led_since_warmup = inp.new_rank === 1;
  else if (inp.prev.led_since_warmup && inp.new_rank !== 1) next.led_since_warmup = false;

  const halfMs = inp.race_start_ms + (inp.race_end_ms - inp.race_start_ms) / 2;
  if (next.rank_at_half === undefined && inp.now_ms >= halfMs) next.rank_at_half = inp.new_rank;

  next.last_rank = inp.new_rank;
  next.live_xp = inp.prev.live_xp + xpDelta;
  next.recent_events = next.recent_events.filter(
    e => inp.now_ms - e.at <= MIDRACE_THRESHOLDS.recent_events_retention_ms,
  );
  return { next, xp_delta: xpDelta, events_this_tick: events };
}
