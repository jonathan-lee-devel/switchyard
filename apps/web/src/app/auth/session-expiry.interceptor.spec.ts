import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService, provideSession } from './auth.service';
import { sessionExpiryInterceptor } from './session-expiry.interceptor';

describe('sessionExpiryInterceptor', () => {
  let http: HttpClient;
  let httpTesting: HttpTestingController;
  let sessionExpired: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([sessionExpiryInterceptor])),
        provideHttpClientTesting(),
        provideSession({ id: 'user-1', email: 'admin@example.com' }),
      ],
    });
    http = TestBed.inject(HttpClient);
    httpTesting = TestBed.inject(HttpTestingController);
    sessionExpired = vi.spyOn(TestBed.inject(AuthService), 'sessionExpired').mockReturnValue();
  });

  afterEach(() => httpTesting.verify());

  async function answer(url: string, status: number): Promise<void> {
    const request = firstValueFrom(http.get(url)).catch(() => undefined);
    httpTesting.expectOne(url).flush(null, { status, statusText: String(status) });
    await request;
  }

  it('ends the session when the API answers 401', async () => {
    await answer('/api/flags', 401);

    expect(sessionExpired).toHaveBeenCalledWith('/');
  });

  it('leaves the auth endpoints and other errors to their callers', async () => {
    await answer('/api/auth/sign-in', 401);
    await answer('/api/auth/me', 401);
    await answer('/api/flags', 500);

    expect(sessionExpired).not.toHaveBeenCalled();
  });
});
