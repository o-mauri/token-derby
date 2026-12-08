import { describe, it, expect } from 'vitest';
import { render } from 'ink-testing-library';
import { describeAchievement } from '@token-derby/shared';
import { AchievementToast } from '../../src/ui/AchievementToast.js';

describe('AchievementToast', () => {
  it('renders the horse name, achievement name, description and XP', () => {
    const { lastFrame } = render(
      <AchievementToast
        horseName="Thundercloud"
        name="Overtake!"
        description="Overtook another horse"
        xp={3}
      />,
    );
    const frame = lastFrame() ?? '';
    expect(frame).toContain('+3 XP');
    expect(frame).toContain('Thundercloud gained Overtake!');
    expect(frame).toContain('Overtook another horse');
  });

  it('renders an unknown achievement name without crashing', () => {
    const event = { name: 'Brand New', xp: 3 } as unknown as { name: string; xp: number };
    const { lastFrame } = render(
      <AchievementToast
        horseName="Thundercloud"
        name={event.name}
        description={describeAchievement(event as never)}
        xp={event.xp}
      />,
    );
    const frame = lastFrame() ?? '';
    expect(frame).toContain('Thundercloud gained Brand New');
    expect(frame).toContain('+3 XP');
  });
});
