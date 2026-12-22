import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { HealthStatus, type HealthResponseDto } from '@jdevel/switchyard-common';
import { ApiStatus } from './api-status';

function render() {
  const fixture = TestBed.createComponent(ApiStatus);
  fixture.detectChanges();
  return fixture;
}

describe('ApiStatus', () => {
  let httpTesting: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ApiStatus],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpTesting.verify());

  it('shows a loading state before the API responds', () => {
    const fixture = render();
    httpTesting.expectOne('/api/health');

    expect(fixture.nativeElement.querySelector('.api-status')?.textContent).toContain(
      'Checking API',
    );
  });

  it('renders the API health status from the shared DTO', async () => {
    const fixture = render();
    const body: HealthResponseDto = {
      status: HealthStatus.Ok,
      service: 'api',
      timestamp: new Date().toISOString(),
      uptimeSeconds: 42,
    };

    httpTesting.expectOne('/api/health').flush(body);
    await fixture.whenStable();

    expect(fixture.nativeElement.querySelector('.api-status')?.textContent).toContain(
      'API ok (up 42s)',
    );
  });

  it('reports the API as unreachable when the request fails', async () => {
    const fixture = render();

    httpTesting.expectOne('/api/health').flush(null, { status: 502, statusText: 'Bad Gateway' });
    await fixture.whenStable();

    expect(fixture.nativeElement.querySelector('.api-status')?.textContent).toContain(
      'API unreachable',
    );
  });
});
