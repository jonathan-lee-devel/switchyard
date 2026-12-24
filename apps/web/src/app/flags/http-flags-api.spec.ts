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

  it('lists, reads, creates, renames and deletes projects', async () => {
    const listed = firstValueFrom(api.listProjects());
    http.expectOne({ method: 'GET', url: '/api/projects' }).flush([]);
    expect(await listed).toEqual([]);

    const read = firstValueFrom(api.getProject('checkout web'));
    http.expectOne({ method: 'GET', url: '/api/projects/checkout%20web' }).flush({ key: 'x' });
    expect((await read).key).toBe('x');

    const created = firstValueFrom(api.createProject({ key: 'web', name: 'Web' }));
    const request = http.expectOne({ method: 'POST', url: '/api/projects' });
    expect(request.request.body).toEqual({ key: 'web', name: 'Web' });
    request.flush({ key: 'web' });
    expect((await created).key).toBe('web');

    const renamed = firstValueFrom(api.updateProject('web', { name: 'Storefront' }));
    const patch = http.expectOne({ method: 'PATCH', url: '/api/projects/web' });
    expect(patch.request.body).toEqual({ name: 'Storefront' });
    patch.flush({ key: 'web', name: 'Storefront' });
    expect((await renamed).name).toBe('Storefront');

    const deleted = firstValueFrom(api.deleteProject('web'));
    http
      .expectOne({ method: 'DELETE', url: '/api/projects/web' })
      .flush(null, { status: 204, statusText: 'No Content' });
    await expect(deleted).resolves.toBeNull();
  });

  it("reads a project's environments and flags under it", async () => {
    const environments = firstValueFrom(api.listEnvironments('web'));
    const flags = firstValueFrom(api.listFlags('web'));

    http.expectOne({ method: 'GET', url: '/api/projects/web/environments' }).flush([]);
    http.expectOne({ method: 'GET', url: '/api/projects/web/flags' }).flush([]);

    expect(await environments).toEqual([]);
    expect(await flags).toEqual([]);
  });

  it("manages a project's user attributes, whatever is in their names", async () => {
    const url = '/api/projects/web/user-attributes';
    const name = 'https://example.com/plan';
    const encoded = `${url}/https%3A%2F%2Fexample.com%2Fplan`;

    const listed = firstValueFrom(api.listUserAttributes('web'));
    http.expectOne({ method: 'GET', url }).flush([]);
    expect(await listed).toEqual([]);

    const body = { description: 'Billing plan', values: ['pro'] };
    const created = firstValueFrom(api.createUserAttribute('web', { name, ...body }));
    const post = http.expectOne({ method: 'POST', url });
    expect(post.request.body).toEqual({ name, ...body });
    post.flush({ name, ...body });
    expect((await created).name).toBe(name);

    const updated = firstValueFrom(api.updateUserAttribute('web', name, body));
    const patch = http.expectOne({ method: 'PATCH', url: encoded });
    expect(patch.request.body).toEqual(body);
    patch.flush({ name, ...body });
    expect((await updated).values).toEqual(['pro']);

    const deleted = firstValueFrom(api.deleteUserAttribute('web', name));
    http
      .expectOne({ method: 'DELETE', url: encoded })
      .flush(null, { status: 204, statusText: 'No Content' });
    await expect(deleted).resolves.toBeNull();
  });

  it('creates flags with POST and changes them with PATCH on the flag key', async () => {
    const body = {
      key: 'dark-mode',
      name: 'Dark mode',
      description: '',
      type: 'boolean' as const,
      enabledIn: [],
    };
    const created = firstValueFrom(api.createFlag('web', body));
    const request = http.expectOne({ method: 'POST', url: '/api/projects/web/flags' });
    expect(request.request.body).toEqual(body);
    request.flush({ key: 'dark-mode' });
    expect((await created).key).toBe('dark-mode');

    const updated = firstValueFrom(
      api.updateFlag('web', 'dark-mode', { environment: 'staging', killed: true }),
    );
    http
      .expectOne({ method: 'PATCH', url: '/api/projects/web/flags/dark-mode' })
      .flush({ key: 'dark-mode' });
    expect((await updated).key).toBe('dark-mode');
  });

  it('removes a flag from an environment with DELETE under the flag', async () => {
    const removed = firstValueFrom(api.removeFlag('web', 'dark-mode', 'staging'));
    http
      .expectOne({
        method: 'DELETE',
        url: '/api/projects/web/flags/dark-mode/environments/staging',
      })
      .flush(null, { status: 204, statusText: 'No Content' });

    // A 204 has no body.
    await expect(removed).resolves.toBeNull();
  });

  it("lists, creates and revokes an environment's SDK keys under it", async () => {
    const listed = firstValueFrom(api.listSdkKeys('web', 'staging'));
    http
      .expectOne({ method: 'GET', url: '/api/projects/web/environments/staging/sdk-keys' })
      .flush([]);
    expect(await listed).toEqual([]);

    const created = firstValueFrom(api.createSdkKey('web', 'staging', { name: 'Web app' }));
    const request = http.expectOne({
      method: 'POST',
      url: '/api/projects/web/environments/staging/sdk-keys',
    });
    expect(request.request.body).toEqual({ name: 'Web app' });
    request.flush({ id: '0123456789abcdef' });
    expect((await created).id).toBe('0123456789abcdef');

    const revoked = firstValueFrom(api.revokeSdkKey('web', 'staging', '0123456789abcdef'), {
      defaultValue: undefined,
    });
    http
      .expectOne({
        method: 'DELETE',
        url: '/api/projects/web/environments/staging/sdk-keys/0123456789abcdef',
      })
      .flush(null, { status: 204, statusText: 'No Content' });
    await revoked;
  });

  it("fails with the API's message", async () => {
    const created = firstValueFrom(
      api.createFlag('web', {
        key: 'x',
        name: 'x',
        description: '',
        type: 'boolean',
        enabledIn: [],
      }),
    );

    http
      .expectOne('/api/projects/web/flags')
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
