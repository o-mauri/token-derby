import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { GetMarketHistoryResponse, GetMarketsResponse } from '@token-derby/shared';
import { WITH_SESSION } from '../session/session.interceptor';

/** Market prices for a race; sent with the session so members also get not-joined runners. */
@Injectable()
export class MarketApi {
  private readonly http = inject(HttpClient);

  markets(code: string): Promise<GetMarketsResponse> {
    return firstValueFrom(this.http.get<GetMarketsResponse>(`/api/races/${encodeURIComponent(code)}/markets`, { context: new HttpContext().set(WITH_SESSION, true) }));
  }

  history(code: string): Promise<GetMarketHistoryResponse> {
    return firstValueFrom(this.http.get<GetMarketHistoryResponse>(`/api/races/${encodeURIComponent(code)}/markets/history`, { context: new HttpContext().set(WITH_SESSION, true) }));
  }
}
