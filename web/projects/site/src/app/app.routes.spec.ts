import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { routes } from './app.routes';
import { provideTrailingSlashUrls } from './trailing-slash';

async function go(url: string) {
  TestBed.configureTestingModule({
    providers: [provideRouter(routes, withComponentInputBinding()), provideTrailingSlashUrls(), provideHttpClient(), provideHttpClientTesting()],
  });
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(url);
  return harness.routeNativeElement as HTMLElement;
}

describe('site routes', () => {
  it('maps / to home', async () => {
    expect((await go('/')).getAttribute('data-page')).toBe('home');
  });

  it('sends the old /org-manager sign-in landing home, keeping its error', async () => {
    const el = await go('/org-manager?auth_error=expired');
    expect(el.getAttribute('data-page')).toBe('home');
    expect(el.querySelector('.auth-error')?.textContent?.trim()).toBe('That sign-in took too long. Try again.');
  });

  it('sends the old /link hand-off from `token-derby link` to the Google link page', async () => {
    expect((await go('/link')).getAttribute('data-page')).toBe('link-google');
  });

  it('sends the retired TV view to the org page', async () => {
    for (const url of ['/org/acme/live', '/org/acme/live/']) {
      TestBed.resetTestingModule();
      await go(url);
      expect(TestBed.inject(Router).url, url).toBe('/org/acme');
    }
  });

  it('maps /race/ABC123 to the race page', async () => {
    expect((await go('/race/ABC123')).getAttribute('data-page')).toBe('race');
  });

  it('accepts lower-case race codes (the page upper-cases them)', async () => {
    expect((await go('/race/abc123')).getAttribute('data-page')).toBe('race');
  });

  it('strips a trailing slash', async () => {
    expect((await go('/race/ABC123/')).getAttribute('data-page')).toBe('race');
  });

  it('maps /org/Acme to the org dashboard and /org/Acme/races to its races page', async () => {
    // The org pages sit inside the shell that shares their data.
    expect((await go('/org/Acme')).querySelector('[data-page]')?.getAttribute('data-page')).toBe('org');
    TestBed.resetTestingModule();
    expect((await go('/org/Acme/races')).querySelector('[data-page]')?.getAttribute('data-page')).toBe('org-races');
    TestBed.resetTestingModule();
    expect((await go('/org/Acme/league')).querySelector('[data-page]')?.getAttribute('data-page')).toBe('org-league');
  });

  it.each(['/org/bad-name!', '/org/WayTooLongOrgName', '/org/Acme/nope'])('renders not-found for %s', async (url) => {
    const el = await go(url);
    expect(el.querySelector('td-not-found h2')?.textContent).toBe('Page not found');
  });

  it.each(['/race/AB-123', '/race/', '/nope', '/race/ABC/extra'])('renders not-found for %s', async (url) => {
    const el = await go(url);
    expect(el.querySelector('td-not-found h2')?.textContent).toBe('Page not found');
  });
});
