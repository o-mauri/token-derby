import type { Meta, StoryObj } from '@storybook/angular-vite';
import { moduleMetadata } from '@storybook/angular-vite';
import { TrophyIcon } from './trophy';

const DESIGNS = [
  { kind: 'season', tier: 1, label: 'Division 1 Champion' },
  { kind: 'season', tier: 2, label: 'Division 2 Champion' },
  { kind: 'season', tier: 3, label: 'Lower division champion' },
  { kind: 'race', tier: 1, label: 'Race Winner' },
  { kind: 'division', tier: 1, label: 'Division 1 Race Win' },
  { kind: 'division', tier: 2, label: 'Division 2 Race Win' },
  { kind: 'division', tier: 3, label: 'Lower division race win' },
] as const;

const label = 'font-size:var(--td-text-sm);color:var(--td-text-muted);text-align:center';

const meta: Meta<TrophyIcon> = {
  title: 'Trophies/Trophy',
  component: TrophyIcon,
  args: { kind: 'season', tier: 1, scale: 4 },
  argTypes: {
    kind: { control: 'select', options: ['season', 'race', 'division'] },
    tier: { control: 'select', options: [1, 2, 3] },
    scale: { control: { type: 'number', min: 1, max: 8, step: 1 } },
  },
  render: (args) => ({ props: args, template: `<td-trophy [kind]="kind" [tier]="tier" [scale]="scale" />` }),
};
export default meta;
type S = StoryObj<TrophyIcon>;

export const Single: S = {};

/** All seven designs side by side, as on the art reference. */
export const AllDesigns: StoryObj = {
  decorators: [moduleMetadata({ imports: [TrophyIcon] })],
  parameters: { layout: 'padded' },
  render: () => ({
    props: { designs: DESIGNS, label },
    template: `
      <div style="display:flex;flex-wrap:wrap;align-items:flex-end;gap:var(--td-space-7)">
        @for (d of designs; track d.label) {
          <figure style="margin:0;display:grid;justify-items:center;gap:var(--td-space-2)">
            <td-trophy [kind]="d.kind" [tier]="d.tier" [scale]="4" />
            <figcaption [style]="label">{{ d.label }}</figcaption>
          </figure>
        }
      </div>`,
  }),
};

export const Season1: S = { args: { kind: 'season', tier: 1 } };
export const Season2: S = { args: { kind: 'season', tier: 2 } };
export const Season3: S = { args: { kind: 'season', tier: 3 } };
export const RaceWin: S = { args: { kind: 'race', tier: 1 } };
export const Division1: S = { args: { kind: 'division', tier: 1 } };
export const Division2: S = { args: { kind: 'division', tier: 2 } };
export const Division3: S = { args: { kind: 'division', tier: 3 } };
