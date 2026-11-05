import type { Meta, StoryObj } from '@storybook/angular-vite';
import { applicationConfig } from '@storybook/angular-vite';
import { provideRouter, withDisabledInitialNavigation } from '@angular/router';
import { SECTIONS, WIN_ROW, WIN_ROW_WITH_NOT_JOINED } from '../fixture';
import { findRow } from '../logic';
import { MarketRowView } from './market-row';

const meta: Meta<MarketRowView> = {
  title: 'Market/Row',
  component: MarketRowView,
  decorators: [applicationConfig({ providers: [provideRouter([], withDisabledInitialNavigation())] })],
  parameters: { layout: 'padded' },
  args: { row: WIN_ROW, link: ['/market', 'acme', 'K7QX', 'win'] },
  render: (args) => ({ props: args, template: `<div style="max-width:1100px"><td-market-row [row]="row" [link]="link" /></div>` }),
};
export default meta;
type S = StoryObj<MarketRowView>;

/** Hover or tab to it: the border lights up, and it opens the market's chart. */
export const ToWin: S = {};
export const ToPodium: S = { args: { row: findRow(SECTIONS, 'podium')! } };
/** A division market: only that division's runners. */
export const DivisionWin: S = { args: { row: findRow(SECTIONS, 'division-1')! } };
/** Signed-in members can show runners who haven't joined: dashed, and tagged. */
export const WithNotJoined: S = { args: { row: WIN_ROW_WITH_NOT_JOINED } };
/** Without a link: no chevron, no hover. */
export const Plain: S = { args: { link: null } };
/** 40-character names (the limit): the chip's name truncates rather than widening the row. */
export const LongNames: S = { args: { row: { ...WIN_ROW, runners: WIN_ROW.runners.map((r, i) => (i < 2 ? { ...r, horse: { ...r.horse, name: i ? 'Neigh Sayer of the Northern Downs III' : 'Sir Gallopsalot the Magnificent Steed Jr' } } : r)) } } };
/** Phone width: the name sits above the chips, which wrap inside the row. */
export const Narrow: S = { render: (args) => ({ props: args, template: `<div style="width:360px"><td-market-row [row]="row" [link]="link" /></div>` }) };
