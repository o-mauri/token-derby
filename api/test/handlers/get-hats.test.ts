import { describe, it, expect } from 'vitest';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { HATS } from '@token-derby/shared';
import { handler } from '../../src/handlers/get-hats.js';

const call = async (headers: Record<string, string> = {}) =>
  (await handler({ headers } as unknown as APIGatewayProxyEventV2)) as any;

describe('GET /api/hats', () => {
  it('returns every hat in the shared catalogue, publicly cacheable', async () => {
    const res = await call({ 'x-token-derby-cli-version': '4.2.0' });
    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control']).toBe('public, max-age=300');
    const body = JSON.parse(res.body);
    expect(body.hats.map((h: any) => h.id)).toEqual(HATS.map(h => h.id));
    expect(body.hats.find((h: any) => h.id === 'christmas_tree').animation.fps).toBe(4);
  });

  it('needs no identity or CLI version header', async () => {
    const res = await call();
    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body).hats).toHaveLength(HATS.length);
  });
});
