import type { SecretAchievementId } from '@token-derby/shared';

// Served by the API only once a secret is earned, so it stays out of the bundle.
export const SECRET_TEXT: Record<SecretAchievementId, { name: string; description: string }> = {
  'secret-1': { name: 'Ghost Horse', description: 'Entered a race and scored nothing' },
  'secret-2': { name: 'The Hare', description: 'Leading at halfway, finished last' },
  'secret-3': { name: 'Asleep at the Gate', description: 'No tokens in the first quarter of the race, still podium' },
  'secret-4': { name: 'Last Gasp', description: 'Finished last, under 1% behind the horse in front' },
  'secret-5': { name: 'Nemesis', description: 'Finished directly behind the same jockey 3 races running' },
  'secret-6': { name: 'Exactly Average', description: 'Finished exactly in the middle of an odd-sized field' },
  'secret-7': { name: 'British Icon', description: 'Won a race wearing a hat from the London onsite limited edition' },
};
