import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { HealthStatus, type HealthResponseDto } from '@switchyard/common';
import { OverviewPage } from './overview-page';

function health(status: HealthStatus, uptimeSeconds = 42): HealthResponseDto {
  return { status, service: 'api', timestamp: new Date().toISOString(), uptimeSeconds };
}

describe('OverviewPage', () => {
  let fixture: ComponentFixture<OverviewPage>;
  let host: HTMLElement;
  let httpTesting: HttpTestingController;

  const readout = (label: string) =>
    [...host.querySelectorAll('.readout')]
      .find((el) => el.querySelector('dt')?.textContent?.trim() === label)
      ?.querySelector('dd');

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    httpTesting = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(OverviewPage);
    host = fixture.nativeElement;
    // Render without waiting for stability: the health request stays open until a test flushes it.
    fixture.detectChanges();
  });

  afterEach(() => httpTesting.verify());

  it('reads out the API status and uptime', async () => {
    httpTesting.expectOne('/api/health').flush(health(HealthStatus.Ok, 3 * 3_600 + 12 * 60));
    await fixture.whenStable();

    expect(readout('API')?.textContent?.trim()).toBe('ok');
    expect(readout('API')?.classList).toContain('text-primary');
    expect(readout('Uptime')?.textContent?.trim()).toBe('3h 12m');
  });

  it('colours a degraded API as a warning', async () => {
    httpTesting.expectOne('/api/health').flush(health(HealthStatus.Degraded));
    await fixture.whenStable();

    expect(readout('API')?.classList).toContain('text-accent');
  });

  it('reads the API as down when it cannot be reached', async () => {
    httpTesting.expectOne('/api/health').flush(null, { status: 502, statusText: 'Bad Gateway' });
    await fixture.whenStable();

    expect(readout('API')?.textContent).toContain('Unreachable');
    expect(readout('API')?.classList).toContain('text-danger');
  });

  it('does not make up counts the API cannot give yet', () => {
    httpTesting.expectOne('/api/health');

    expect(readout('Flags')?.textContent).toContain('Not tracked yet');
    expect(readout('Environments')?.textContent).toContain('Not tracked yet');
  });

  it('links each setup step to its section', () => {
    httpTesting.expectOne('/api/health');

    const links = [...host.querySelectorAll<HTMLAnchorElement>('.step a')];

    expect(links.map((link) => [link.textContent?.trim(), link.getAttribute('href')])).toEqual([
      ['New environment', '/environments'],
      ['New flag', '/flags'],
      ['Create SDK key', '/environments'],
    ]);
    expect(links[0]?.classList).toContain('btn--primary');
  });
});
