import type { Meta, StoryObj } from '@storybook/angular-vite';
import { AchievementGrid } from './achievement-grid';
import { SAMPLE_FAMILY, SAMPLE_GRID } from './fixtures';

const meta: Meta<AchievementGrid> = {
  title: 'Achievements/Grid',
  component: AchievementGrid,
  parameters: { layout: 'padded' },
  args: { items: SAMPLE_GRID, ladder: false },
  render: (args) => ({ props: args, template: `<td-achievement-grid [items]="items" [ladder]="ladder" />` }),
};
export default meta;
type S = StoryObj<AchievementGrid>;

/** Earned, locked, league and a locked secret. */
export const Grid: S = {};
/** One family's five steps, joined gold up to the last earned. */
export const FamilyLadder: S = { args: { items: SAMPLE_FAMILY, ladder: true } };
