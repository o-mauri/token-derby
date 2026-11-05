import type { Meta, StoryObj } from '@storybook/angular-vite';
import { MarketStatus } from './market-status';

const meta: Meta<MarketStatus> = {
  title: 'Market/Status',
  component: MarketStatus,
  parameters: { layout: 'padded' },
  render: (args) => ({ props: args, template: `<div style="display:flex;flex-direction:column;min-height:420px"><td-market-status [state]="state" /></div>` }),
};
export default meta;
type S = StoryObj<MarketStatus>;

/** The race is live but the market opens a few minutes in. */
export const NotOpen: S = { args: { state: { kind: 'not-open', raceName: 'Acme League Round 5', anchor: { atMs: Date.now(), timeLeftSeconds: 743 } } } };
/** Finished before the market opened, or its history has expired. */
export const NoHistory: S = { args: { state: { kind: 'no-history', raceName: 'Acme League Round 3' } } };
export const NoRaces: S = { args: { state: { kind: 'no-races' } } };
/** The board couldn't be reached; the page keeps retrying. */
export const LoadError: S = { args: { state: { kind: 'error' } } };
export const Narrow: S = { args: NotOpen.args, render: (args) => ({ props: args, template: `<div style="width:360px;display:flex;flex-direction:column;min-height:420px"><td-market-status [state]="state" /></div>` }) };
