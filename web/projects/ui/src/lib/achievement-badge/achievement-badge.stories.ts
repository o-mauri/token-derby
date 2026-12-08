import type { Meta, StoryObj } from '@storybook/angular-vite';
import { moduleMetadata } from '@storybook/angular-vite';
import { ACHIEVEMENTS, type AchievementRing, type Tier } from '@token-derby/shared';
import { AchievementBadge } from './achievement-badge';
import { SCENES } from './scenes';

const TIERS: Tier[] = ['bronze', 'silver', 'gold', 'platinum', 'legendary'];
const RINGS: AchievementRing[] = ['tier', 'repeat', 'league', 'secret'];

// One entry per scene, with the ring and tier of the last achievement using it (a family shows its top step).
const BY_SCENE = [...new Map(ACHIEVEMENTS.map((a) => [a.scene, a])).values()].map((a) => ({
  scene: a.scene,
  label: a.name ?? a.scene,
  ring: a.ring,
  tier: a.ring === 'tier' ? (a.tier ?? 'gold') : undefined,
}));

const label = 'font-size:var(--td-text-xs);color:var(--td-text-muted);text-align:center';

const meta: Meta<AchievementBadge> = {
  title: 'Achievements/Badge',
  component: AchievementBadge,
  args: { scene: 'racer', ring: 'repeat', tier: undefined, locked: false, size: '150px' },
  argTypes: {
    scene: { control: 'select', options: Object.keys(SCENES) },
    ring: { control: 'select', options: RINGS },
    tier: { control: 'select', options: [undefined, ...TIERS] },
  },
  render: (args) => ({
    props: args,
    template: `<td-achievement-badge [scene]="scene" [ring]="ring" [tier]="tier" [locked]="locked" [size]="size" />`,
  }),
};
export default meta;

export const Single: StoryObj<AchievementBadge> = {};

/** Every scene, earned, in its own ring. */
export const EveryScene: StoryObj = {
  decorators: [moduleMetadata({ imports: [AchievementBadge] })],
  parameters: { layout: 'padded' },
  render: () => ({
    props: { badges: BY_SCENE, label },
    template: `
      <div style="display:flex;flex-wrap:wrap;gap:var(--td-space-6)">
        @for (b of badges; track b.scene) {
          <figure style="margin:0;display:grid;justify-items:center;gap:var(--td-space-2);width:120px">
            <td-achievement-badge [scene]="b.scene" [ring]="b.ring" [tier]="b.tier" size="96px" />
            <figcaption [style]="label">{{ b.label }}</figcaption>
          </figure>
        }
      </div>`,
  }),
};

/** A career family shares one scene; only the ring changes with the tier. */
export const FamilyTiers: StoryObj = {
  decorators: [moduleMetadata({ imports: [AchievementBadge] })],
  render: () => ({
    props: { tiers: TIERS, label },
    template: `
      <div style="display:flex;gap:var(--td-space-6)">
        @for (t of tiers; track t) {
          <figure style="margin:0;display:grid;justify-items:center;gap:var(--td-space-2)">
            <td-achievement-badge scene="family-races" ring="tier" [tier]="t" size="120px" />
            <figcaption [style]="label">{{ t }}</figcaption>
          </figure>
        }
      </div>`,
  }),
};

/** Not yet earned: greyscale, dimmed and still. */
export const Locked: StoryObj<AchievementBadge> = { args: { scene: 'family-wins', ring: 'tier', tier: 'gold', locked: true } };

/** A secret not yet found shows only a question mark. */
export const LockedSecret: StoryObj<AchievementBadge> = { args: { scene: 'question', ring: 'secret', locked: true } };

/** Earned legendaries cycle their ring; under reduced motion they hold still. */
export const Legendary: StoryObj<AchievementBadge> = { args: { scene: 'legendary-find', ring: 'tier', tier: 'legendary' } };

/** A locked legendary never animates. */
export const LockedLegendary: StoryObj<AchievementBadge> = { args: { scene: 'family-races', ring: 'tier', tier: 'legendary', locked: true } };
