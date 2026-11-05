import type { Meta, StoryObj } from '@storybook/angular-vite';
import { HISTORY, RANKED_LINES, WIN_LINES, WIN_ROW } from '../fixture';
import { chartLines } from '../logic';
import { PriceChart } from './price-chart';

const meta: Meta<PriceChart> = {
  title: 'Market/Price chart',
  component: PriceChart,
  parameters: { layout: 'padded' },
  args: { lines: WIN_LINES, axes: true, highlight: null },
  render: (args) => ({ props: args, template: `<td-price-chart [lines]="lines" [axes]="axes" [highlight]="highlight" style="height:280px;max-width:960px" />` }),
};
export default meta;
type S = StoryObj<PriceChart>;

/** The whole field's To Win prices. Hover anywhere: the readout snaps to the nearest recorded price. oh, claude! joined late, so its line starts partway across. */
export const ToWin: S = {};
/** A runner card is hovered: its horse is picked out and its latest price shown. */
export const Highlighted: S = { args: { highlight: 'h4' } };
/** The dashboard panel's chart: the first five runners, no axes or box, the y-range fitted to their prices. */
export const NoAxes: S = { args: { lines: RANKED_LINES.slice(0, 5), axes: false }, render: (args) => ({ props: args, template: `<td-price-chart [lines]="lines" [axes]="axes" style="height:150px;width:380px" />` }) };
/** Only the first snapshot so far: one point per horse, at the start. */
export const FirstSnapshot: S = { args: { lines: chartLines(HISTORY.slice(0, 1), WIN_ROW.runners, 'win') } };
export const NoHistory: S = { args: { lines: WIN_LINES.map((l) => ({ ...l, points: [] })) } };
export const Narrow: S = { render: (args) => ({ props: args, template: `<td-price-chart [lines]="lines" [axes]="axes" style="height:240px;width:360px" />` }) };
