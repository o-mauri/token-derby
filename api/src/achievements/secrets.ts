import type { SecretAchievementId } from '@token-derby/shared';

// Served by the API only once a secret is earned, so it stays out of the bundle.
export const SECRET_TEXT: Record<SecretAchievementId, { name: string; description: string }> = {
  'ghost-horse': { name: 'Ghost Horse', description: 'Entered a race and scored nothing' },
  'the-hare': { name: 'The Hare', description: 'Leading at halfway, finished last' },
  'asleep-at-the-gate': { name: 'Asleep at the Gate', description: 'No tokens in the first quarter of the race, still podium' },
  'last-gasp': { name: 'Last Gasp', description: 'Finished last, under 1% behind the horse in front' },
  nemesis: { name: 'Nemesis', description: 'Finished directly behind the same jockey 3 valid races running' },
  'exactly-average': { name: 'Exactly Average', description: 'Finished exactly in the middle of an odd-sized field' },
};
