import type { Meta, StoryObj } from '@storybook/angular-vite';
import { applicationConfig, moduleMetadata } from '@storybook/angular-vite';
import { provideRouter, withDisabledInitialNavigation } from '@angular/router';
import { Panel } from '../../panel/panel';
import { RANKED, RANKED_LINES } from '../fixture';
import type { PanelView } from '../models';
import { MarketPanel } from './market-panel';

const field = (n: number): PanelView => ({ kind: 'live', code: 'K7QX', runners: RANKED.slice(0, n), lines: RANKED_LINES.slice(0, n) });
const LIVE = field(5);
const MANY = field(RANKED.length);
// The MARKET cell of the org dashboard at 1366x768, and at 1920x1080.
const panel = (size: string) => `<td-panel spine="MARKET" [link]="['/market', 'acme', 'K7QX']" style="display:block;container-type:size;${size}"><td-market-panel [view]="view" /></td-panel>`;
const DASHBOARD = 'width:536px;height:226px';
const DASHBOARD_HD = 'width:756px;height:334px';

const meta: Meta<MarketPanel> = {
  title: 'Market/Panel',
  component: MarketPanel,
  decorators: [applicationConfig({ providers: [provideRouter([], withDisabledInitialNavigation())] }), moduleMetadata({ imports: [Panel] })],
  parameters: { layout: 'padded' },
  render: (args) => ({ props: args, template: panel(DASHBOARD) }),
};
export default meta;
type S = StoryObj<MarketPanel>;

/** The live race's To Win runners (joined only), as many as fit, beside their price lines. */
export const Live: S = { args: { view: LIVE } };
/** Eight runners: the list stops at the last whole row that fits, and the chart follows it. */
export const ManyRunners: S = { args: { view: MANY } };
/** Eight runners in the taller cell of a 1920x1080 dashboard: more rows fit. */
export const ManyRunnersHD: S = { args: { view: MANY }, render: (args) => ({ props: args, template: panel(DASHBOARD_HD) }) };
/** A small field: every runner fits, with room to spare. */
export const ThreeRunners: S = { args: { view: field(3) } };
/** The last race, frozen at its final prices until the next one goes live. */
export const Final: S = { args: { view: { ...MANY, kind: 'final' } } };
/** Live, but the market isn't open yet. */
export const OpensIn: S = { args: { view: { kind: 'opens-in', code: 'K7QX', seconds: 743 } } };
/** The last race finished with no price history (before the market opened, or expired). */
export const NoHistory: S = { args: { view: { kind: 'no-history', code: 'K7QX' } } };
/** No race has run yet; the next one is scheduled. */
export const Next: S = { args: { view: { kind: 'next', startsAt: '2026-11-06T09:00:00Z' } } };
export const NoRaceScheduled: S = { args: { view: { kind: 'next', startsAt: null } } };
/** 40-character names (the limit): they scroll. */
export const LongNames: S = { args: { view: { ...LIVE, runners: LIVE.runners.map((r, i) => (i === 0 ? { ...r, horse: { ...r.horse, name: 'Sir Gallopsalot the Magnificent Steed Jr' } } : r)) } as PanelView } };
/** Phone width, stacked with no set height: up to five rows, then the chart below. */
export const Narrow: S = {
  args: { view: MANY },
  render: (args) => ({ props: args, template: `<div style="width:360px"><td-panel spine="MARKET" [link]="['/market', 'acme', 'K7QX']"><td-market-panel [view]="view" /></td-panel></div>` }),
};
