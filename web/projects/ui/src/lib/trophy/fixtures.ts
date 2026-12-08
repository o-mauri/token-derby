import type { Trophy } from '@token-derby/shared';

const HORSES = ['Thunderbolt', 'Grey Matter', 'Nightcap'];
const DIVISIONS: Record<number, string> = { 1: 'Premier', 2: 'Championship', 3: 'League One', 4: 'League Two' };
const base = { org_id: 'org-acme', org_name: 'Acme', stable_horse_id: 'sh-1' } as const;
// Days back from 28 Nov 2026, as an ISO timestamp.
const daysAgo = (n: number) => new Date(Date.UTC(2026, 10, 28 - n, 18)).toISOString();

const season = (division: number, s: number, horse: string, at: string): Trophy =>
  ({ ...base, kind: 'season', division, division_name: DIVISIONS[division]!, season: s, horse_name: horse, at });
const race = (i: number): Trophy =>
  ({ ...base, kind: 'race', division: null, division_name: DIVISIONS[1]!, season: 6 - Math.floor(i / 10), round: 10 - (i % 10), race_id: `race-${i}`, horse_name: HORSES[(i * 7) % 3]!, at: daysAgo(i) });
const division = (i: number, d: number): Trophy =>
  ({ ...base, kind: 'division', division: d, division_name: DIVISIONS[d]!, season: 6 - Math.floor(i / 10), round: 10 - (i % 10), race_id: `div-race-${i}`, horse_name: HORSES[(i * 5) % 3]!, at: daysAgo(i) });

/** One of each of the seven designs, newest first. */
export const SAMPLE_EACH_TROPHY: Trophy[] = [
  season(1, 6, 'Thunderbolt', '2026-11-14T18:00:00.000Z'),
  season(2, 4, 'Grey Matter', '2026-10-17T18:00:00.000Z'),
  season(3, 2, 'Thunderbolt', '2026-09-19T18:00:00.000Z'),
  race(0),
  division(1, 1),
  division(2, 2),
  division(3, 4),
];

const SEASONS: Trophy[] = SAMPLE_EACH_TROPHY.slice(0, 3);
const RACES: Trophy[] = Array.from({ length: 38 }, (_, i) => race(i));
const DIVS: Trophy[] = Array.from({ length: 41 }, (_, i) => division(i, [1, 2, 2, 1, 3, 2, 1, 4, 2, 2, 1, 3, 3, 2, 1, 2, 4, 1, 2][i % 19]!));

/** A full cabinet, newest first like the API: 3 titles, 38 race wins and 41 division wins. */
export const SAMPLE_CABINET: Trophy[] = [...SEASONS, ...RACES, ...DIVS].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
