import type { AchievementDef, AchievementDefBase } from './types.js';
import type { AchievementName } from '../midrace.js';
import { MIDRACE_XP } from '../midrace.js';

// Display-only definitions. Secrets carry no name or description.
const DEFS = [
  { id: 'racer', name: 'Racer!', description: 'Raced continuously for an hour', scene: 'racer', ring: 'repeat', section: 'in-race', repeatable: true, secret: false, xp: MIDRACE_XP.racer, paid_in_race: true, trigger: 'race-finish', backfill: true },
  { id: 'overtake', name: 'Overtake!', description: 'Overtook another horse', scene: 'overtake', ring: 'repeat', section: 'in-race', repeatable: true, secret: false, xp: MIDRACE_XP.overtake, paid_in_race: true, trigger: 'race-finish', backfill: true },
  { id: 'pacesetter', name: 'Pacesetter!', description: 'Led the race for an hour straight', scene: 'pacesetter', ring: 'repeat', section: 'in-race', repeatable: true, secret: false, xp: MIDRACE_XP.pacesetter, paid_in_race: true, trigger: 'race-finish', backfill: true },
  { id: 'stampede', name: 'Stampede!', description: 'Gained 70,000+ tokens in a single minute', scene: 'stampede', ring: 'repeat', section: 'in-race', repeatable: true, secret: false, xp: MIDRACE_XP.stampede, paid_in_race: true, trigger: 'race-finish', backfill: true },
  { id: 'took-the-lead', name: 'Took the lead!', description: 'Charged into first place', scene: 'took-the-lead', ring: 'repeat', section: 'in-race', repeatable: true, secret: false, xp: MIDRACE_XP.took_lead, paid_in_race: true, trigger: 'race-finish', backfill: true },
  { id: 'comeback', name: 'Comeback!', description: 'Climbed from last place to the top half', scene: 'comeback', ring: 'repeat', section: 'in-race', repeatable: true, secret: false, xp: MIDRACE_XP.comeback, paid_in_race: true, trigger: 'race-finish', backfill: true },
  { id: 'pulled-away', name: 'Pulled Away!', description: 'Grew the lead by 50,000+ tokens in a minute', scene: 'pulled-away', ring: 'repeat', section: 'in-race', repeatable: true, secret: false, xp: MIDRACE_XP.pulled_away, paid_in_race: true, trigger: 'race-finish', backfill: true },
  { id: 'marathon', name: 'Marathon', description: 'Raced 4 hours straight', scene: 'marathon', ring: 'repeat', section: 'in-race', repeatable: true, secret: false, xp: MIDRACE_XP.marathon, paid_in_race: true, trigger: 'race-finish', backfill: false },
  { id: 'charge', name: 'Charge!', description: 'Climbed 3+ places in one beat', scene: 'charge', ring: 'repeat', section: 'in-race', repeatable: true, secret: false, xp: MIDRACE_XP.charge, paid_in_race: true, trigger: 'race-finish', backfill: false },
  { id: 'photo-finish', name: 'Photo Finish', description: 'Won by under 1% of 2nd place\'s distance', scene: 'photo-finish', ring: 'repeat', section: 'results', repeatable: true, secret: false, xp: 25, trigger: 'race-finish', backfill: true },
  { id: 'wire-to-wire', name: 'Wire to Wire', description: 'Led from the end of warm-up to the finish', scene: 'wire-to-wire', ring: 'repeat', section: 'results', repeatable: true, secret: false, xp: 40, trigger: 'race-finish', backfill: false },
  { id: 'last-to-first', name: 'Last to First', description: 'Spent at least 10% of the race in last place, then won', scene: 'last-to-first', ring: 'repeat', section: 'results', repeatable: true, secret: false, xp: 40, trigger: 'race-finish', backfill: false },
  { id: 'runaway', name: 'Runaway', description: 'Won with 2x 2nd place\'s distance', scene: 'runaway', ring: 'repeat', section: 'results', repeatable: true, secret: false, xp: 30, trigger: 'race-finish', backfill: true },
  { id: 'bridesmaid', name: 'Bridesmaid', description: 'Finished 2nd', scene: 'bridesmaid', ring: 'repeat', section: 'results', repeatable: true, secret: false, xp: 10, trigger: 'race-finish', backfill: true },
  { id: 'wooden-spoon', name: 'Wooden Spoon', description: 'Finished dead last in a field of 5+', scene: 'wooden-spoon', ring: 'repeat', section: 'results', repeatable: true, secret: false, xp: 5, trigger: 'race-finish', backfill: true },
  { id: 'snatched-it', name: 'Snatched It', description: 'Took the lead in the final 5% of the race and won', scene: 'snatched-it', ring: 'repeat', section: 'results', repeatable: true, secret: false, xp: 30, trigger: 'race-finish', backfill: false },
  { id: 'weekend-warrior', name: 'Weekend Warrior', description: 'Raced in a race that spanned a Saturday and a Sunday', scene: 'weekend-warrior', ring: 'repeat', section: 'results', repeatable: true, secret: false, xp: 15, trigger: 'race-finish', backfill: true },
  { id: 'fashionably-late', name: 'Fashionably Late', description: 'Joined after 50% of the race had gone, still finished on the podium', scene: 'fashionably-late', ring: 'repeat', section: 'results', repeatable: true, secret: false, xp: 20, trigger: 'race-finish', backfill: true },
  { id: 'early-bird', name: 'Early Bird', description: 'First horse to join the race', scene: 'early-bird', ring: 'repeat', section: 'results', repeatable: true, secret: false, xp: 5, trigger: 'race-finish', backfill: true },
  { id: 'glass-cannon', name: 'Glass Cannon', description: 'Won with no hat equipped', scene: 'glass-cannon', ring: 'repeat', section: 'results', repeatable: true, secret: false, xp: 20, trigger: 'race-finish', backfill: true },
  { id: 'races-1', name: 'First Steps', description: 'Raced in 1 race', scene: 'family-races', ring: 'tier', tier: 'bronze', family: 'races', target: 1, section: 'career', repeatable: false, secret: false, xp: 10, trigger: 'race-finish', backfill: true },
  { id: 'races-10', name: 'Regular', description: 'Raced in 10 races', scene: 'family-races', ring: 'tier', tier: 'silver', family: 'races', target: 10, section: 'career', repeatable: false, secret: false, xp: 25, trigger: 'race-finish', backfill: true },
  { id: 'races-50', name: 'Veteran', description: 'Raced in 50 races', scene: 'family-races', ring: 'tier', tier: 'gold', family: 'races', target: 50, section: 'career', repeatable: false, secret: false, xp: 75, trigger: 'race-finish', backfill: true },
  { id: 'races-100', name: 'Centurion', description: 'Raced in 100 races', scene: 'family-races', ring: 'tier', tier: 'platinum', family: 'races', target: 100, section: 'career', repeatable: false, secret: false, xp: 150, trigger: 'race-finish', backfill: true },
  { id: 'races-500', name: 'Iron Horse', description: 'Raced in 500 races', scene: 'family-races', ring: 'tier', tier: 'legendary', family: 'races', target: 500, section: 'career', repeatable: false, secret: false, xp: 500, trigger: 'race-finish', backfill: true },
  { id: 'wins-1', name: 'First Win', description: 'Won 1 race', scene: 'family-wins', ring: 'tier', tier: 'bronze', family: 'wins', target: 1, section: 'career', repeatable: false, secret: false, xp: 25, trigger: 'race-finish', backfill: true },
  { id: 'wins-5', name: 'Contender', description: 'Won 5 races', scene: 'family-wins', ring: 'tier', tier: 'silver', family: 'wins', target: 5, section: 'career', repeatable: false, secret: false, xp: 50, trigger: 'race-finish', backfill: true },
  { id: 'wins-25', name: 'Serial Winner', description: 'Won 25 races', scene: 'family-wins', ring: 'tier', tier: 'gold', family: 'wins', target: 25, section: 'career', repeatable: false, secret: false, xp: 125, trigger: 'race-finish', backfill: true },
  { id: 'wins-50', name: 'Dominator', description: 'Won 50 races', scene: 'family-wins', ring: 'tier', tier: 'platinum', family: 'wins', target: 50, section: 'career', repeatable: false, secret: false, xp: 250, trigger: 'race-finish', backfill: true },
  { id: 'wins-100', name: 'Legend', description: 'Won 100 races', scene: 'family-wins', ring: 'tier', tier: 'legendary', family: 'wins', target: 100, section: 'career', repeatable: false, secret: false, xp: 500, trigger: 'race-finish', backfill: true },
  { id: 'podiums-1', name: 'On the Box', description: 'Finished on the podium in 1 race', scene: 'family-podiums', ring: 'tier', tier: 'bronze', family: 'podiums', target: 1, section: 'career', repeatable: false, secret: false, xp: 15, trigger: 'race-finish', backfill: true },
  { id: 'podiums-10', name: 'Podium Regular', description: 'Finished on the podium in 10 races', scene: 'family-podiums', ring: 'tier', tier: 'silver', family: 'podiums', target: 10, section: 'career', repeatable: false, secret: false, xp: 40, trigger: 'race-finish', backfill: true },
  { id: 'podiums-50', name: 'Podium Fixture', description: 'Finished on the podium in 50 races', scene: 'family-podiums', ring: 'tier', tier: 'gold', family: 'podiums', target: 50, section: 'career', repeatable: false, secret: false, xp: 100, trigger: 'race-finish', backfill: true },
  { id: 'podiums-100', name: 'Podium Pro', description: 'Finished on the podium in 100 races', scene: 'family-podiums', ring: 'tier', tier: 'platinum', family: 'podiums', target: 100, section: 'career', repeatable: false, secret: false, xp: 200, trigger: 'race-finish', backfill: true },
  { id: 'podiums-250', name: 'Podium Legend', description: 'Finished on the podium in 250 races', scene: 'family-podiums', ring: 'tier', tier: 'legendary', family: 'podiums', target: 250, section: 'career', repeatable: false, secret: false, xp: 500, trigger: 'race-finish', backfill: true },
  { id: 'tokens-10m', name: 'Ten Million', description: 'Scored 10,000,000 career tokens', scene: 'family-tokens', ring: 'tier', tier: 'bronze', family: 'tokens', target: 1e7, section: 'career', repeatable: false, secret: false, xp: 10, trigger: 'race-finish', backfill: true },
  { id: 'tokens-100m', name: 'Hundred Million', description: 'Scored 100,000,000 career tokens', scene: 'family-tokens', ring: 'tier', tier: 'silver', family: 'tokens', target: 1e8, section: 'career', repeatable: false, secret: false, xp: 40, trigger: 'race-finish', backfill: true },
  { id: 'tokens-500m', name: 'Half a Billion', description: 'Scored 500,000,000 career tokens', scene: 'family-tokens', ring: 'tier', tier: 'gold', family: 'tokens', target: 5e8, section: 'career', repeatable: false, secret: false, xp: 100, trigger: 'race-finish', backfill: true },
  { id: 'tokens-1b', name: 'Billionaire', description: 'Scored 1,000,000,000 career tokens', scene: 'family-tokens', ring: 'tier', tier: 'platinum', family: 'tokens', target: 1e9, section: 'career', repeatable: false, secret: false, xp: 200, trigger: 'race-finish', backfill: true },
  { id: 'tokens-5b', name: 'Token Tycoon', description: 'Scored 5,000,000,000 career tokens', scene: 'family-tokens', ring: 'tier', tier: 'legendary', family: 'tokens', target: 5e9, section: 'career', repeatable: false, secret: false, xp: 500, trigger: 'race-finish', backfill: true },
  { id: 'hats-1', name: 'First Hat', description: 'Collected 1 hat', scene: 'family-hats', ring: 'tier', tier: 'bronze', family: 'hats', target: 1, section: 'career', repeatable: false, secret: false, xp: 10, trigger: 'hat-gained', backfill: true },
  { id: 'hats-5', name: 'Hat Hoarder II', description: 'Collected 5 hats', scene: 'family-hats', ring: 'tier', tier: 'silver', family: 'hats', target: 5, section: 'career', repeatable: false, secret: false, xp: 30, trigger: 'hat-gained', backfill: true },
  { id: 'hats-10', name: 'Hat Hoarder III', description: 'Collected 10 hats', scene: 'family-hats', ring: 'tier', tier: 'gold', family: 'hats', target: 10, section: 'career', repeatable: false, secret: false, xp: 60, trigger: 'hat-gained', backfill: true },
  { id: 'hats-25', name: 'Hat Hoarder IV', description: 'Collected 25 hats', scene: 'family-hats', ring: 'tier', tier: 'platinum', family: 'hats', target: 25, section: 'career', repeatable: false, secret: false, xp: 150, trigger: 'hat-gained', backfill: true },
  { id: 'hats-50', name: 'Hat Hoarder V', description: 'Collected 50 hats', scene: 'family-hats', ring: 'tier', tier: 'legendary', family: 'hats', target: 50, section: 'career', repeatable: false, secret: false, xp: 350, trigger: 'hat-gained', backfill: true },
  { id: 'rare-find', name: 'Rare Find', description: 'First rare hat', scene: 'rare-find', ring: 'tier', section: 'career', repeatable: false, secret: false, xp: 25, trigger: 'hat-gained', backfill: true },
  { id: 'epic-find', name: 'Epic Find', description: 'First epic hat', scene: 'epic-find', ring: 'tier', section: 'career', repeatable: false, secret: false, xp: 75, trigger: 'hat-gained', backfill: true },
  { id: 'legendary-find', name: 'Legendary Find', description: 'First legendary hat', scene: 'legendary-find', ring: 'tier', section: 'career', repeatable: false, secret: false, xp: 200, trigger: 'hat-gained', backfill: true },
  { id: 'hat-trick', name: 'Hat-Trick', description: 'Won 3 races in a row', scene: 'hat-trick', ring: 'tier', section: 'career', repeatable: false, secret: false, xp: 150, trigger: 'race-finish', backfill: true },
  { id: 'podium-run', name: 'Podium Run', description: 'Podium in 5 races in a row', scene: 'podium-run', ring: 'tier', section: 'career', repeatable: false, secret: false, xp: 100, trigger: 'race-finish', backfill: true },
  { id: 'league-debut', name: 'League Debut', description: 'Ran your first league fixture', scene: 'league-debut', ring: 'league', section: 'league', repeatable: false, secret: false, xp: 25, trigger: 'race-finish', backfill: true },
  { id: 'top-flight', name: 'Top Flight', description: 'Reached division 1', scene: 'top-flight', ring: 'league', section: 'league', repeatable: false, secret: false, xp: 100, trigger: 'league-rollover', backfill: true },
  { id: 'division-champion', name: 'Division Champion', description: 'Won your division in a season', scene: 'division-champion', ring: 'league', section: 'league', repeatable: false, secret: false, xp: 150, trigger: 'league-rollover', backfill: true },
  { id: 'ultimate-champion', name: 'Ultimate Champion', description: 'Won the top division of a league', scene: 'ultimate-champion', ring: 'league', section: 'league', repeatable: false, secret: false, xp: 400, trigger: 'league-rollover', backfill: true },
  { id: 'promoted', name: 'Promoted', description: 'Moved up a division', scene: 'promoted', ring: 'league', section: 'league', repeatable: false, secret: false, xp: 75, trigger: 'league-rollover', backfill: true },
  { id: 'giant-killer', name: 'Giant Killer', description: 'Beat the reigning Ultimate Champion in a fixture', scene: 'giant-killer', ring: 'league', section: 'league', repeatable: false, secret: false, xp: 60, trigger: 'race-finish', backfill: true },
  { id: 'great-escape', name: 'Great Escape', description: 'Was in the relegation zone before the final fixture and finished the season clear of it', scene: 'great-escape', ring: 'league', section: 'league', repeatable: false, secret: false, xp: 60, trigger: 'league-rollover', backfill: true },
  { id: 'yo-yo', name: 'Yo-Yo', description: 'Promoted one season, relegated the next', scene: 'yo-yo', ring: 'league', section: 'league', repeatable: false, secret: false, xp: 20, trigger: 'league-rollover', backfill: true },
  { id: 'swan-song', name: 'Swan Song', description: 'Won the final fixture of a season', scene: 'swan-song', ring: 'league', section: 'league', repeatable: false, secret: false, xp: 50, trigger: 'race-finish', backfill: true },
  { id: 'secret-1', scene: 'secret-1', ring: 'secret', section: 'secret', repeatable: true, secret: true, xp: 5, trigger: 'race-finish', backfill: true },
  { id: 'secret-2', scene: 'secret-2', ring: 'secret', section: 'secret', repeatable: false, secret: true, xp: 25, trigger: 'race-finish', backfill: false },
  { id: 'secret-3', scene: 'secret-3', ring: 'secret', section: 'secret', repeatable: false, secret: true, xp: 50, trigger: 'race-finish', backfill: true },
  { id: 'secret-4', scene: 'secret-4', ring: 'secret', section: 'secret', repeatable: false, secret: true, xp: 25, trigger: 'race-finish', backfill: true },
  { id: 'secret-5', scene: 'secret-5', ring: 'secret', section: 'secret', repeatable: false, secret: true, xp: 75, trigger: 'race-finish', backfill: true },
  { id: 'secret-6', scene: 'secret-6', ring: 'secret', section: 'secret', repeatable: false, secret: true, xp: 50, trigger: 'race-finish', backfill: true },
  { id: 'secret-7', scene: 'secret-7', ring: 'secret', section: 'secret', repeatable: false, secret: true, xp: 50, trigger: 'race-finish', backfill: true },
] as const satisfies readonly AchievementDefBase[];

type Def = (typeof DEFS)[number];

export type AchievementId = Def['id'];
export type SecretAchievementId = Extract<Def, { secret: true }>['id'];
export type RaceAchievementId = Extract<Def, { trigger: 'race-finish' }>['id'];

export const ACHIEVEMENTS: readonly AchievementDef[] = DEFS;

const BY_ID = new Map<AchievementId, AchievementDef>(ACHIEVEMENTS.map(a => [a.id, a]));

export function achievementById(id: AchievementId): AchievementDef {
  const def = BY_ID.get(id);
  if (!def) throw new Error(`Unknown achievement id: ${id}`);
  return def;
}

// Mid-race toast name -> registry id.
export const MIDRACE_ACHIEVEMENT_IDS: Record<AchievementName, AchievementId> = {
  'Racer!': 'racer',
  'Overtake!': 'overtake',
  'Pacesetter!': 'pacesetter',
  'Stampede!': 'stampede',
  'Took the lead!': 'took-the-lead',
  'Comeback!': 'comeback',
  'Pulled Away!': 'pulled-away',
  Marathon: 'marathon',
  'Charge!': 'charge',
};
