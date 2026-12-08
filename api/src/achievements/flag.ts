// Gates achievement grants and XP payouts; off unless ACHIEVEMENTS_LIVE=1.
export function achievementsLive(): boolean {
  return process.env.ACHIEVEMENTS_LIVE === '1';
}
