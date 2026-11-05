import type { Meta, StoryObj } from '@storybook/angular-vite';
import { applicationConfig, moduleMetadata } from '@storybook/angular-vite';
import { provideRouter, withDisabledInitialNavigation } from '@angular/router';
import { Panel } from '../../panel/panel';
import { TOP_LINES, TOP_THREE } from '../fixture';
import type { PanelView } from '../models';
import { MarketPanel } from './market-panel';

const LIVE: PanelView = { kind: 'live', code: 'K7QX', top: TOP_THREE, lines: TOP_LINES };

const meta: Meta<MarketPanel> = {
  title: 'Market/Panel',
  component: MarketPanel,
  decorators: [applicationConfig({ providers: [provideRouter([], withDisabledInitialNavigation())] }), moduleMetadata({ imports: [Panel] })],
  parameters: { layout: 'padded' },
  render: (args) => ({ props: args, template: `<td-panel spine="MARKET" [link]="['/market', 'acme', 'K7QX']" style="height:260px;max-width:860px"><td-market-panel [view]="view" /></td-panel>` }),
};
export default meta;
type S = StoryObj<MarketPanel>;

/** The live race's To Win favourites (joined runners only) beside their price lines. */
export const Live: S = { args: { view: LIVE } };
/** The last race, frozen at its final prices until the next one goes live. */
export const Final: S = { args: { view: { ...LIVE, kind: 'final' } } };
/** Live, but the market isn't open yet. */
export const OpensIn: S = { args: { view: { kind: 'opens-in', code: 'K7QX', seconds: 743 } } };
/** The last race finished with no price history (before the market opened, or expired). */
export const NoHistory: S = { args: { view: { kind: 'no-history', code: 'K7QX' } } };
/** No race has run yet; the next one is scheduled. */
export const Next: S = { args: { view: { kind: 'next', startsAt: '2026-11-06T09:00:00Z' } } };
export const NoRaceScheduled: S = { args: { view: { kind: 'next', startsAt: null } } };
/** 40-character names (the limit): they scroll. */
export const LongNames: S = { args: { view: { ...LIVE, top: TOP_THREE.map((r, i) => (i === 0 ? { ...r, horse: { ...r.horse, name: 'Sir Gallopsalot the Magnificent Steed Jr' } } : r)) } } };
/** Phone width: the chart drops below the top three. */
export const Narrow: S = {
  args: { view: LIVE },
  render: (args) => ({ props: args, template: `<div style="width:360px"><td-panel spine="MARKET" [link]="['/market', 'acme', 'K7QX']"><td-market-panel [view]="view" /></td-panel></div>` }),
};
