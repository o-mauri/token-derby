import type { Meta, StoryObj } from '@storybook/angular-vite';
import { TrophiesLatest } from './trophies-latest';
import { SAMPLE_CABINET, SAMPLE_EACH_TROPHY } from './fixtures';

const meta: Meta<TrophiesLatest> = {
  title: 'Trophies/Latest',
  component: TrophiesLatest,
  parameters: { layout: 'padded' },
  args: { trophies: SAMPLE_CABINET, scale: 2 },
  render: (args) => ({ props: args, template: `<td-trophies-latest [trophies]="trophies" [scale]="scale" style="max-width:26rem" />` }),
};
export default meta;
type S = StoryObj<TrophiesLatest>;

export const Latest: S = {};
export const Mixed: S = { args: { trophies: SAMPLE_EACH_TROPHY } };
export const Empty: S = { args: { trophies: [] } };
