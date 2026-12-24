import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SELF_HOSTING_GROUPS, SelfHostingPage } from './self-hosting-page';

/** An element's text with runs of whitespace collapsed. */
function text(el: Element | null | undefined): string | undefined {
  return el?.textContent?.replace(/\s+/g, ' ').trim();
}

describe('SelfHostingPage', () => {
  let fixture: ComponentFixture<SelfHostingPage>;
  let host: HTMLElement;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    fixture = TestBed.createComponent(SelfHostingPage);
    host = fixture.nativeElement;
    await fixture.whenStable();
  });

  /** The first column of a section's table. */
  function names(section: string): (string | undefined)[] {
    return [...host.querySelectorAll(`#${section} [role=cell].table__name`)].map((el) => text(el));
  }

  // The footer's API status asks for the API's health.
  afterEach(() => TestBed.inject(HttpTestingController).match(() => true));

  it('links each sidebar entry to its section, in page order', () => {
    const ids = SELF_HOSTING_GROUPS.flatMap((group) => group.sections).map((section) => section.id);
    const links = [...host.querySelectorAll('.sidebar__link')];

    expect(links.map((link) => link.getAttribute('href')?.split('#')[1])).toEqual(ids);
    expect([...host.querySelectorAll('section[id]')].map((section) => section.id)).toEqual(ids);
  });

  it('lists the infrastructure and every environment variable to set', () => {
    expect(names('what-you-need')).toEqual(['Docker', 'Postgres 17', 'A domain with HTTPS']);
    expect(names('api-variables')).toEqual([
      'DATABASE_URL',
      'ADMIN_EMAIL',
      'ADMIN_PASSWORD',
      'TRUST_PROXY',
      'PORT',
    ]);
    expect(names('admin-portal-variables')).toEqual(['API_URL', 'PORT']);
  });

  it('starts an instance with the compose file in the repository', () => {
    const quickStart = host.querySelector('#quick-start');

    expect(quickStart?.querySelector('.prose a')?.getAttribute('href')).toBe(
      'https://github.com/jonathan-lee-devel/switchyard/blob/main/compose.production.yml',
    );
    expect(text(quickStart?.querySelectorAll('.terminal__command')[1])).toBe(
      '$ docker compose -f compose.production.yml up -d --build',
    );
  });

  it('shows the .env file highlighted, with a button that copies it', () => {
    const panel = host.querySelector('#quick-start app-code-panel');

    expect(text(panel?.querySelector('.code-panel__file'))).toBe('.env');
    expect(text(panel?.querySelector('.tok--comment'))).toContain('openssl rand -hex 24');
    expect(panel?.querySelector('button')?.getAttribute('aria-label')).toBe('Copy the .env file');
  });

  it('ends with a way to fix the page and a next step', () => {
    expect(host.querySelector('.pager__edit a')?.getAttribute('href')).toContain(
      'apps/docs/src/app/docs/self-hosting-page.html',
    );
    expect(host.querySelector('.pager__next')?.getAttribute('href')).toBe('/docs/angular');
  });
});
