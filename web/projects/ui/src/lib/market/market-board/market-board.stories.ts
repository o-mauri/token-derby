import type { Meta, StoryObj } from '@storybook/angular-vite';
import { applicationConfig } from '@storybook/angular-vite';
import { provideRouter, withDisabledInitialNavigation } from '@angular/router';
import { HORSES, PRICES, SECTIONS, SECTIONS_WITH_NOT_JOINED } from '../fixture';
import { buildSections } from '../logic';
import type { MarketRow } from '../models';
import { MarketBoard } from './market-board';

const rowLink = (row: MarketRow) => ['/market', 'acme', 'K7QX', row.id];
const NO_DIVISIONS = HORSES.map((h) => ({ ...h, division: undefined }));

const meta: Meta<MarketBoard> = {
  title: 'Market/Board',
  component: MarketBoard,
  decorators: [applicationConfig({ providers: [provideRouter([], withDisabledInitialNavigation())] })],
  parameters: { layout: 'padded' },
  args: { sections: SECTIONS, rowLink },
  render: (args) => ({ props: args, template: `<div style="max-width:1100px"><td-market-board [sections]="sections" [rowLink]="rowLink" /></div>` }),
};
export default meta;
type S = StoryObj<MarketBoard>;

/** A league race: the race's markets, then Premier (Win + Podium) and Contenders (Win only, under 4 runners). Rookies has 1 runner, so no market. */
export const League: S = {};
/** With "Show not-joined" on. */
export const WithNotJoined: S = { args: { sections: SECTIONS_WITH_NOT_JOINED } };
/** A race without divisions: just To Win and To Podium. */
export const NoDivisions: S = { args: { sections: buildSections(NO_DIVISIONS, PRICES, undefined, false) } };
export const Narrow: S = { render: (args) => ({ props: args, template: `<div style="width:360px"><td-market-board [sections]="sections" [rowLink]="rowLink" /></div>` }) };
