import type { Meta, StoryObj } from '@storybook/angular-vite';
import { WIN_LINES, runnerOf } from '../fixture';
import { MarketRunnerCard } from './market-runner-card';

const colourOf = (id: string) => WIN_LINES.find((l) => l.horse.horse_id === id)?.colour ?? null;

const meta: Meta<MarketRunnerCard> = {
  title: 'Market/Runner card',
  component: MarketRunnerCard,
  parameters: { layout: 'padded' },
  args: { runner: runnerOf('h1'), colour: colourOf('h1'), division: 'Premier', active: false },
  render: (args) => ({ props: args, template: `<div style="max-width:960px"><td-market-runner-card [runner]="runner" [colour]="colour" [division]="division" [active]="active" /></div>` }),
};
export default meta;
type S = StoryObj<MarketRunnerCard>;

export const Leader: S = {};
/** Joined a third of the way into the race. */
export const LateJoiner: S = { args: { runner: runnerOf('h4'), colour: colourOf('h4') } };
/** A long shot: YES is low, NO is high. */
export const LongShot: S = { args: { runner: runnerOf('h8'), colour: colourOf('h8'), division: 'Rookies' } };
export const NotJoined: S = { args: { runner: runnerOf('nj'), colour: '#a9a9a9', division: null } };
/** Its line is picked out on the chart (hovered card or line). */
export const Active: S = { args: { active: true } };
/** A race without divisions. */
export const NoDivision: S = { args: { division: null } };
/** All the runners, as they sit under the chart. */
export const Field: S = {
  args: { runner: runnerOf('h1') },
  render: () => ({
    props: { runners: WIN_LINES.map((l) => ({ runner: runnerOf(l.horse.horse_id), colour: l.colour })) },
    template: `<div style="max-width:960px;display:grid;gap:8px">@for (r of runners; track r.runner.horse.horse_id) { <td-market-runner-card [runner]="r.runner" [colour]="r.colour" division="Premier" /> }</div>`,
  }),
};
/** Phone width: the division and banked give way to the prices. */
export const Narrow: S = { render: (args) => ({ props: args, template: `<div style="width:360px"><td-market-runner-card [runner]="runner" [colour]="colour" [division]="division" /></div>` }) };
