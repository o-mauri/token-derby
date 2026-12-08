export type TrophyKind = 'season' | 'race' | 'division';

export type Trophy = {
  kind: TrophyKind;
  // Null for `race` trophies, which belong to no single division.
  division: number | null;
  division_name: string;
  org_id: string;
  org_name: string;
  season: number;
  round?: number;
  race_id?: string;
  stable_horse_id: string;
  horse_name: string;
  at: string;
};

export type GetTrophiesResponse = { trophies: Trophy[] };

// Division 1, division 2, or any lower division. A null division maps to 1.
export function trophyTier(division: number | null): 1 | 2 | 3 {
  if (division === 2) return 2;
  if (division !== null && division >= 3) return 3;
  return 1;
}
