import type { AchievementId, GetAchievementsResponse, GetJockeyResponse, GetTrophiesResponse, StableHorse, Trophy } from '@token-derby/shared';

export const PREVIEW_JOCKEY: GetJockeyResponse = { user_id: 'u1', display_name: 'Omar', created_at: '2026-05-14T10:00:00Z' };

const C = { body: '#8B4513', mane: '#2b1a0e', tail: '#2b1a0e', saddle: '#C0392B' };
export const PREVIEW_STABLE: StableHorse[] = [
  { stable_horse_id: 'h1', name: 'Gallopz', colors: C, created_at: '2026-05-14T10:00:00Z', xp: 4200, races_entered: 412, wins: 31, podiums: 61, total_tokens: 41_000_000, total_finishing_position: 1100,
    hats: [{ id: 'party_hat', obtained_at: '2026-06-02T00:00:00Z' }, { id: 'cowboy_hat', obtained_at: '2026-08-01T00:00:00Z' }], equipped_hat: 1 },
  { stable_horse_id: 'h2', name: 'Comet', colors: { ...C, body: '#d9d4cc', saddle: '#3b82f6' }, created_at: '2026-07-01T00:00:00Z', xp: 900, races_entered: 100, wins: 0, podiums: 0, total_tokens: 7_000_000, total_finishing_position: 400 },
];

const g = (id: AchievementId, last_at: string, count = 1) => ({ id, count, first_at: last_at, last_at });

/** A jockey part-way up every family, with a few repeatables and one found secret. */
export function previewAchievements(empty: boolean): GetAchievementsResponse {
  if (empty) return { grants: [], secrets: [], progress: { races: 0, wins: 0, podiums: 0, tokens: 0, hats: 0 }, hidden_secrets: 6 };
  return {
    grants: [
      g('races-1', '2026-05-14T12:00:00Z'), g('races-10', '2026-06-01T12:00:00Z'), g('races-50', '2026-07-20T12:00:00Z'), g('races-100', '2026-09-02T12:00:00Z'), g('races-500', '2026-11-18T12:00:00Z'),
      g('wins-1', '2026-05-20T12:00:00Z'), g('wins-5', '2026-07-03T12:00:00Z'), g('wins-25', '2026-10-28T12:00:00Z'),
      g('podiums-1', '2026-05-15T12:00:00Z'), g('podiums-10', '2026-07-01T12:00:00Z'), g('podiums-50', '2026-11-15T12:00:00Z'),
      g('tokens-10m', '2026-07-11T12:00:00Z'), g('hats-1', '2026-06-02T12:00:00Z'), g('hats-5', '2026-10-02T12:00:00Z'),
      g('rare-find', '2026-08-01T12:00:00Z'), g('hat-trick', '2026-10-30T12:00:00Z'),
      g('stampede', '2026-11-17T15:00:00Z', 12), g('overtake', '2026-11-16T15:00:00Z', 41), g('took-the-lead', '2026-11-10T15:00:00Z', 6),
      g('bridesmaid', '2026-11-11T15:00:00Z', 7), g('wooden-spoon', '2026-11-12T15:00:00Z', 3),
      g('league-debut', '2026-09-01T12:00:00Z'), g('promoted', '2026-10-01T00:00:00Z', 2),
      g('secret-1', '2026-11-02T12:00:00Z', 2),
    ],
    secrets: [{ id: 'secret-1', name: 'Fixture Secret', description: 'Preview only' }],
    progress: { races: 512, wins: 31, podiums: 61, tokens: 48_000_000, hats: 7 },
    hidden_secrets: 5,
  };
}

const DIVISIONS = ['Premier', 'Championship', 'League One', 'League Two'];

/** A jockey with a few titles, 25 race wins and 45 division wins, newest first. */
export function previewTrophies(empty: boolean): GetTrophiesResponse {
  if (empty) return { trophies: [] };
  const day = 86_400_000, now = Date.parse('2026-12-01T12:00:00Z');
  const base = (i: number, kind: Trophy['kind'], division: number | null) => ({
    kind, division, division_name: division ? DIVISIONS[division - 1]! : '', org_id: 'o1', org_name: 'Acme Racing',
    season: 1 + Math.floor(i / 20), stable_horse_id: i % 3 ? 'h1' : 'h2', horse_name: i % 3 ? 'Gallopz' : 'Comet',
    at: new Date(now - i * day * 2).toISOString(),
  }) satisfies Trophy;
  const trophies: Trophy[] = [
    ...[1, 2, 3].map((i) => base(i * 20, 'season', Math.min(i, 3))),
    ...Array.from({ length: 25 }, (_, i) => ({ ...base(i, 'race', null), round: 1 + (i % 12), race_id: `r${i}` })),
    ...Array.from({ length: 45 }, (_, i) => ({ ...base(i + 1, 'division', 1 + (i % 4)), round: 1 + (i % 12), race_id: `d${i}` })),
  ];
  return { trophies: trophies.sort((a, b) => Date.parse(b.at) - Date.parse(a.at)) };
}
