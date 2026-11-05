import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { OrgApi } from '../org/org-api';
import { MarketApi } from './market-api';
import { MarketData } from './market-data';

/** Holds the market data for the board and its charts, so moving between them reuses what's loaded. */
@Component({
  selector: 'site-market-shell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet],
  // Here rather than on the route, so the data and its polls are destroyed with the shell.
  providers: [OrgApi, MarketApi, MarketData],
  host: { style: 'display: contents' },
  template: `<router-outlet />`,
})
export class MarketShell {}
