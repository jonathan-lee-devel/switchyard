import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { HealthStatus, type HealthResponseDto } from '@jdevel/switchyard-common';
import { of } from 'rxjs';
import { FAKE_PROJECT, fakeFlagsApiWith, provideFakeFlagsApi } from '../../flags/fake-flags-api';
import type { FlagsApi } from '../../flags/flags-api';
import { OverviewPage, listPhrase } from './overview-page';

function health(status: HealthStatus, uptimeSeconds = 42): HealthResponseDto {
  return { status, service: 'api', timestamp: new Date().toISOString(), uptimeSeconds };
}

/** An element's text with runs of whitespace collapsed. */
function text(el: Element | undefined | null): string | undefined {
  return el?.textContent?.replace(/\s+/g, ' ').trim();
}

describe('OverviewPage', () => {
  let fixture: ComponentFixture<OverviewPage>;
  let host: HTMLElement;
  let httpTesting: HttpTestingController;

  /** Renders the page in `project`, answering the health check with `body`. */
  async function render(
    project: string,
    body: HealthResponseDto | 'down' = health(HealthStatus.Ok),
    api?: Partial<FlagsApi>,
  ): Promise<void> {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideFakeFlagsApi(0, { project }),
        ...(api ? [fakeFlagsApiWith(api)] : []),
      ],
    });
    httpTesting = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(OverviewPage);
    host = fixture.nativeElement;
    fixture.detectChanges();
    const request = httpTesting.expectOne('/api/health');
    if (body === 'down') {
      request.flush(null, { status: 502, statusText: 'Bad Gateway' });
    } else {
      request.flush(body);
    }
    await fixture.whenStable();
  }

  afterEach(() => httpTesting.verify());

  const readout = (label: string) =>
    [...host.querySelectorAll('.readout')]
      .find((el) => el.querySelector('dt')?.textContent?.trim() === label)
      ?.querySelector('dd');
  const steps = () => [...host.querySelectorAll<HTMLElement>('.step')];

  it('reads out the API status', async () => {
    await render(FAKE_PROJECT);

    expect(readout('API')?.textContent?.trim()).toBe('ok');
    expect(readout('API')?.classList).toContain('text-go');
  });

  it('colours a degraded API as a warning', async () => {
    await render(FAKE_PROJECT, health(HealthStatus.Degraded));

    expect(readout('API')?.classList).toContain('text-caution');
  });

  it('reads the API as down when it cannot be reached', async () => {
    await render(FAKE_PROJECT, 'down');

    expect(readout('API')?.textContent).toContain('Unreachable');
    expect(readout('API')?.classList).toContain('text-stop');
  });

  it("counts the open project's SDK keys, flags and environments", async () => {
    await render(FAKE_PROJECT);

    expect(text(readout('SDK keys'))).toBe('6');
    expect(text(readout('Flags'))).toBe('6');
    expect(text(readout('Environments'))).toBe('3');
  });

  it('names the project in its description', async () => {
    await render(FAKE_PROJECT);

    expect(text(host.querySelector('app-page-header p'))).toContain('How Checkout Web is set up.');
  });

  it('ticks off every step in a project that is serving apps', async () => {
    await render(FAKE_PROJECT);

    expect(text(host.querySelector('.setup__count'))).toBe('4 of 4 done');
    expect(steps().every((step) => step.classList.contains('step--done'))).toBe(true);
    expect(host.querySelectorAll('.step a')).toHaveLength(0);
    expect(text(steps()[1]?.querySelector('.step__description'))).toBe(
      'Flags can target userId, email, plan, country and 1 more. Add or remove attributes any time.',
    );
  });

  it('leads a new project to its user attributes, first flag and SDK key', async () => {
    await render('mobile-app');

    expect(text(host.querySelector('.setup__count'))).toBe('1 of 4 done');
    expect(text(steps()[0]?.querySelector('.step__title'))).toBe('Environments are ready');
    expect(text(steps()[0]?.querySelector('.step__description'))).toBe(
      'development, staging and production are set up. Add or remove environments any time.',
    );
    expect(text(steps()[0]?.querySelector('.step__done'))).toBe('Done');
    expect(text(steps()[1]?.querySelector('.step__description'))).toBe(
      'Flags can target userId so far. Add what else your app knows, such as plan or email.',
    );

    const links = [...host.querySelectorAll<HTMLAnchorElement>('.step a')];
    expect(links.map((link) => [text(link), link.getAttribute('href')])).toEqual([
      ['Add attributes', '/projects/mobile-app/user-attributes'],
      ['New flag', '/projects/mobile-app/flags'],
      ['Create SDK key', '/projects/mobile-app/environments'],
    ]);
    expect(links[0]?.classList).toContain('btn--primary');
    expect(links[1]?.classList).not.toContain('btn--primary');
  });

  it('asks for an environment first in a project without any', async () => {
    await render('mobile-app', health(HealthStatus.Ok), { listEnvironments: () => of([]) });

    expect(text(host.querySelector('.setup__count'))).toBe('0 of 4 done');
    expect(text(steps()[0]?.querySelector('.step__title'))).toBe('Create an environment');
    const first = steps()[0]?.querySelector('a');
    expect(text(first)).toBe('New environment');
    expect(first?.getAttribute('href')).toBe('/projects/mobile-app/environments');
    expect(first?.classList).toContain('btn--primary');
  });
});

describe('listPhrase', () => {
  it('joins items the way a sentence would', () => {
    expect(listPhrase([])).toBe('');
    expect(listPhrase(['a'])).toBe('a');
    expect(listPhrase(['a', 'b'])).toBe('a and b');
    expect(listPhrase(['a', 'b', 'c'])).toBe('a, b and c');
  });
});
