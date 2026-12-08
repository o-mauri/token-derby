import type { Meta, StoryObj } from '@storybook/angular-vite';
import { TrophyCabinet } from './trophy-cabinet';
import { SAMPLE_CABINET, SAMPLE_EACH_TROPHY } from './fixtures';

const meta: Meta<TrophyCabinet> = {
  title: 'Trophies/Cabinet',
  component: TrophyCabinet,
  parameters: { layout: 'padded' },
  args: { trophies: SAMPLE_CABINET, scale: 3 },
  render: (args) => ({ props: args, template: `<td-trophy-cabinet [trophies]="trophies" [scale]="scale" style="max-width:1040px" />` }),
};
export default meta;
type S = StoryObj<TrophyCabinet>;

/** 3 titles, 38 race wins and 41 division wins: the long shelves stop at two rows with "+N more". */
export const Full: S = {};

/** One trophy of each design. */
export const OneOfEach: S = { args: { trophies: SAMPLE_EACH_TROPHY } };

/** Only race wins: the other shelves are hidden. */
export const RaceWinsOnly: S = { args: { trophies: SAMPLE_CABINET.filter((t) => t.kind === 'race') } };

/** No trophies: the cabinet renders nothing, so the page supplies its own empty message. */
export const Empty: S = { args: { trophies: [] } };

/** On a phone fewer trophies fit on each plank. */
export const PhoneWidth: S = {
  parameters: { viewport: { defaultViewport: 'phone' } },
  render: (args) => ({ props: args, template: `<td-trophy-cabinet [trophies]="trophies" [scale]="scale" style="width:358px" />` }),
};
