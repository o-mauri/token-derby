import type { Meta, StoryObj } from '@storybook/angular-vite';
import { AchievementsLatest } from './latest-list';
import { SAMPLE_LATEST } from './fixtures';

const meta: Meta<AchievementsLatest> = {
  title: 'Achievements/Latest list',
  component: AchievementsLatest,
  parameters: { layout: 'padded' },
  args: { items: SAMPLE_LATEST },
  render: (args) => ({ props: args, template: `<td-achievements-latest [items]="items" style="max-width:26rem" />` }),
};
export default meta;
type S = StoryObj<AchievementsLatest>;

export const Latest: S = {};
export const Empty: S = { args: { items: [] } };
