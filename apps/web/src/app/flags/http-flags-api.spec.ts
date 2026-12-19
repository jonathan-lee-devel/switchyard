import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { HttpFlagsApi, apiErrorMessage } from './http-flags-api';

describe('HttpFlagsApi', () => {
  let api: HttpFlagsApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(HttpFlagsApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('reads environments and flags', async () => {
    const environments = firstValueFrom(api.listEnvironments());
    const flags = firstValueFrom(api.listFlags());

    http.expectOne({ method: 'GET', url: '/api/environments' }).flush([]);
    http.expectOne({ method: 'GET', url: '/api/flags' }).flush([]);

    expect(await environments).toEqual([]);
    expect(await flags).toEqual([]);
  });

  it('creates with POST and changes with PATCH on the flag key', async () => {
    const body = {
      key: 'dark-mode',
      name: 'Dark mode',
      description: '',
      type: 'boolean' as const,
      enabledIn: [],
    };
    const created = firstValueFrom(api.createFlag(body));
    const request = http.expectOne({ method: 'POST', url: '/api/flags' });
    expect(request.request.body).toEqual(body);
    request.flush({ key: 'dark-mode' });
    expect((await created).key).toBe('dark-mode');

    const updated = firstValueFrom(
      api.updateFlag('dark-mode', { environment: 'staging', killed: true }),
    );
    http.expectOne({ method: 'PATCH', url: '/api/flags/dark-mode' }).flush({ key: 'dark-mode' });
    expect((await updated).key).toBe('dark-mode');
  });

  it('removes a flag from an environment with DELETE under the flag', async () => {
    const removed = firstValueFrom(api.removeFlag('dark-mode', 'staging'));
    http
      .expectOne({ method: 'DELETE', url: '/api/flags/dark-mode/environments/staging' })
      .flush(null, { status: 204, statusText: 'No Content' });

    // A 204 has no body.
    await expect(removed).resolves.toBeNull();
  });

  it("lists, creates and revokes an environment's SDK keys under it", async () => {
    const listed = firstValueFrom(api.listSdkKeys('staging'));
    http.expectOne({ method: 'GET', url: '/api/environments/staging/sdk-keys' }).flush([]);
    expect(await listed).toEqual([]);

    const created = firstValueFrom(api.createSdkKey('staging', { name: 'Web app' }));
    const request = http.expectOne({ method: 'POST', url: '/api/environments/staging/sdk-keys' });
    expect(request.request.body).toEqual({ name: 'Web app' });
    request.flush({ id: '0123456789abcdef' });
    expect((await created).id).toBe('0123456789abcdef');

    const revoked = firstValueFrom(api.revokeSdkKey('staging', '0123456789abcdef'), {
      defaultValue: undefined,
    });
    http
      .expectOne({
        method: 'DELETE',
        url: '/api/environments/staging/sdk-keys/0123456789abcdef',
      })
      .flush(null, { status: 204, statusText: 'No Content' });
    await revoked;
  });

  it("fails with the API's message", async () => {
    const created = firstValueFrom(
      api.createFlag({ key: 'x', name: 'x', description: '', type: 'boolean', enabledIn: [] }),
    );

    http
      .expectOne('/api/flags')
      .flush(
        { statusCode: 409, message: 'A flag with the key "x" already exists.' },
        { status: 409, statusText: 'Conflict' },
      );

    await expect(created).rejects.toThrow('A flag with the key "x" already exists.');
  });
});

function response(status: number, error: unknown, statusText = 'Bad Request') {
  return new HttpErrorResponse({ status, statusText, error });
}

describe('apiErrorMessage', () => {
  it('joins the problems of a body that failed validation', () => {
    expect(apiErrorMessage(response(400, { message: ['name: Required', 'key: Invalid'] }))).toBe(
      'name: Required · key: Invalid',
    );
  });

  it('says the API is down when a proxy answers for it', () => {
    expect(apiErrorMessage(response(502, '', 'Bad Gateway'))).toBe(
      'The API is not responding (502). Check that it is running and can reach its database.',
    );
  });

  it('says when the API cannot be reached', () => {
    expect(apiErrorMessage(response(0, null, ''))).toBe(
      'The API could not be reached. Check that it is running.',
    );
  });

  it('falls back to the status when the body says nothing', () => {
    expect(apiErrorMessage(response(500, 'oops', 'Internal Server Error'))).toBe(
      'The API answered 500 Internal Server Error.',
    );
    expect(apiErrorMessage(new Error('x'))).toBe('Something went wrong. Try again.');
  });
});
