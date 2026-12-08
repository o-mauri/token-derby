export const ACHIEVEMENT_NAMES = [
  'Racer!',
  'Overtake!',
  'Pacesetter!',
  'Stampede!',
  'Took the lead!',
  'Comeback!',
  'Pulled Away!',
  'Marathon',
  'Charge!',
] as const;

export type AchievementName = typeof ACHIEVEMENT_NAMES[number];

export const ACHIEVEMENT_DESCRIPTIONS: Record<AchievementName, string> = {
  'Racer!': 'Raced continuously for an hour',
  'Overtake!': 'Overtook another horse',
  'Pacesetter!': 'Led the race for an hour straight',
  'Stampede!': 'Gained 70,000+ tokens in a single minute',
  'Took the lead!': 'Charged into first place',
  'Comeback!': 'Climbed from last place to the top half',
  'Pulled Away!': 'Grew the lead by 50,000+ tokens in a minute',
  'Marathon': 'Raced 4 hours straight',
  'Charge!': 'Climbed 3+ places at once',
};

// Describe an Overtake! event with multi-position climb.
export function overtakeDescription(positionsClimbed: number): string {
  if (positionsClimbed <= 1) return 'Overtook another horse';
  return `Overtook ${positionsClimbed} horses`;
}

// Description for an event. Only Overtake! varies, by positions climbed.
export function describeAchievement(event: { name: AchievementName; xp: number }): string {
  if (event.name === 'Overtake!') {
    return overtakeDescription(Math.floor(event.xp / 3));
  }
  return ACHIEVEMENT_DESCRIPTIONS[event.name];
}

export const MIDRACE_XP = {
  racer: 1,
  overtake: 3,
  pacesetter: 3,
  stampede: 2,
  took_lead: 5,
  comeback: 5,
  pulled_away: 3,
  marathon: 15,
  charge: 8,
} as const;

export const MIDRACE_CAPS = {
  racer_awards: 5,
  overtake_awards: 5,
  pacesetter_awards: 3,
  lead_take_awards: 3,
  marathon_awards: 2,
  charge_awards: 3,
  // Stampede! and Pulled Away! are cooldown-based, not per-race-capped.
  // Comeback! is tracked as a boolean (comeback_awarded) — not a counter.
} as const;

export const MIDRACE_THRESHOLDS = {
  warm_up_fraction: 0.08,              // first 8% of race time
  streak_hour_ms: 3_600_000,           // 1 hour for Racer!/Pacesetter!
  marathon_ms: 14_400_000,             // 4 hours for Marathon
  charge_places: 3,                    // places climbed in one beat for Charge!
  racer_dt_cap_ms: 90_000,             // single-tick credit cap for Racer!
  stampede_tokens: 70_000,             // tokens-in-a-minute threshold
  stampede_cooldown_ms: 7_200_000,     // 2 hours
  pulled_away_gap: 50_000,             // gap-growth threshold per minute
  pulled_away_cooldown_ms: 7_200_000,  // 2 hours
  recent_events_retention_ms: 90_000,  // sliding window for recent_events
} as const;

export type RecentEvent = {
  at: number;
  name: AchievementName;
  xp: number;
};
