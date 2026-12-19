import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { CLOCK } from '../../clock';
import { FakeFlagsApi, provideFakeFlagsApi } from '../../flags/fake-flags-api';
import { FLAGS_API, type FlagsApi } from '../../flags/flags-api';
import { EnvironmentsPage, flagsOnSummary } from './environments-page';

const NOW = Date.parse('2026-12-14T12:00:00Z');

/** An element's text with runs of whitespace collapsed. */
function text(el: Element | undefined | null): string | undefined {
  return el?.textContent?.replace(/\s+/g, ' ').trim();
}

/** Sets a control's value the way typing or choosing would, so ngModel sees it. */
function type(target: HTMLInputElement | HTMLSelectElement, value: string): void {
  target.value = value;
  target.dispatchEvent(new Event(target instanceof HTMLSelectElement ? 'change' : 'input'));
}

describe('EnvironmentsPage', () => {
  let fixture: ComponentFixture<EnvironmentsPage>;
  let host: HTMLElement;

  async function render(api?: Partial<FlagsApi>): Promise<void> {
    TestBed.configureTestingModule({
      providers: [
        { provide: CLOCK, useValue: () => NOW },
        provideFakeFlagsApi(),
        ...(api ? [{ provide: FLAGS_API, useFactory: () => withOverrides(api) }] : []),
      ],
    });
    fixture = TestBed.createComponent(EnvironmentsPage);
    host = fixture.nativeElement;
    await fixture.whenStable();
  }

  const rows = () => [...host.querySelectorAll<HTMLElement>('.env')];
  const row = (key: string) => rows().find((el) => text(el.querySelector('.env__key')) === key);
  const section = () => host.querySelector<HTMLElement>('app-sdk-keys-section')!;
  const keyRows = () => [...section().querySelectorAll<HTMLElement>('.sdk-key')];
  const keyRow = (name: string) =>
    keyRows().find((el) => text(el.querySelector('.sdk-key__title')) === name);
  const tab = (environment: string) =>
    section().querySelector<HTMLInputElement>(`input[type="radio"][value="${environment}"]`)!;
  const dialog = () => host.querySelector<HTMLElement>('[role="dialog"]');
  const hint = () => text(host.querySelector('.modal__hint'));

  function button(label: string, root: ParentNode = host): HTMLButtonElement {
    const found = [...root.querySelectorAll('button')].find(
      (el) => text(el)?.toLowerCase() === label.toLowerCase(),
    );
    if (!found) {
      throw new Error(`No button "${label}"`);
    }
    return found;
  }

  function input(selector: string, root: ParentNode = dialog() ?? host): HTMLInputElement {
    const found = root.querySelector<HTMLInputElement>(selector);
    if (!found) {
      throw new Error(`No input ${selector}`);
    }
    return found;
  }

  function select(root: ParentNode = dialog() ?? host): HTMLSelectElement {
    const found = root.querySelector('select');
    if (!found) {
      throw new Error('No select');
    }
    return found;
  }

  async function act(action: () => void): Promise<void> {
    action();
    fixture.detectChanges();
    await fixture.whenStable();
  }

  async function submit(): Promise<void> {
    await act(() => dialog()?.querySelector<HTMLButtonElement>('button[type="submit"]')?.click());
  }

  describe('list', () => {
    beforeEach(() => render());

    it('lists each environment with its flags on and its SDK keys', () => {
      expect(rows().map((el) => text(el.querySelector('.env__key')))).toEqual([
        'development',
        'staging',
        'production',
      ]);
      expect(text(row('development')?.querySelector('.env__flags'))).toBe('6 of 6 all on');
      expect(text(row('production')?.querySelector('.env__flags'))).toBe('4 of 6 2 off');
      expect(text(row('development')?.querySelector('.keys-summary'))).toBe(
        '1 key last used 12m ago',
      );
      expect(text(row('production')?.querySelector('.keys-summary'))).toBe(
        '3 keys last used just now',
      );
    });

    it('marks production', () => {
      expect(row('production')?.querySelector('.production-tag')).not.toBeNull();
      expect(row('staging')?.querySelector('.production-tag')).toBeNull();
    });
  });

  describe('new environment', () => {
    beforeEach(async () => {
      await render();
      await act(() => button('+ New environment').click());
    });

    it('creates one from a name, with its flags copied', async () => {
      await act(() => type(input('input[placeholder="QA"]'), 'QA env'));
      expect(input('input[placeholder="qa"]').value).toBe('qa-env');

      await act(() => input('input[type="radio"]:not(:checked)').click());
      await act(() => type(select(), 'development'));
      await submit();

      expect(dialog()).toBeNull();
      expect(row('qa-env')?.querySelector('.production-tag')).not.toBeNull();
      expect(text(row('qa-env')?.querySelector('.env__flags'))).toBe('6 of 6 all on');
    });

    it('starts with no flags unless told to copy', async () => {
      await act(() => type(input('input[placeholder="QA"]'), 'QA'));
      expect(text(dialog()?.querySelector('select')?.selectedOptions[0])).toBe('No flags');
      await submit();

      expect(text(row('qa')?.querySelector('.env__flags'))).toBe('0 of 0 no flags');
    });

    it('refuses a key that is taken', async () => {
      await act(() => type(input('input[placeholder="QA"]'), 'Staging'));
      await submit();

      expect(dialog()).not.toBeNull();
      expect(hint()).toBe('An environment with the key "staging" already exists.');
    });
  });

  it('deletes an environment once its key is typed', async () => {
    await render();
    await act(() => button('Delete', row('staging')).click());

    expect(button('Delete environment', dialog()!).disabled).toBe(true);
    await act(() => type(input('input'), 'staging'));
    await submit();

    expect(dialog()).toBeNull();
    expect(row('staging')).toBeUndefined();
  });

  describe('SDK keys', () => {
    beforeEach(() => render());

    it("lists production's keys first, oldest first, with their secrets hidden", () => {
      expect(tab('production').checked).toBe(true);
      expect(keyRows().map((el) => text(el.querySelector('.sdk-key__title')))).toEqual([
        'Old iOS build',
        'Marketing site',
        'Web app',
      ]);
      // The dots stand in for the secret on screen; screen readers hear "secret hidden".
      expect(text(keyRow('Web app')?.querySelector('.sdk-key__code'))).toBe(
        `sysdk_0d5b8e2f6a1c9347_${'•'.repeat(12)}secret hidden`,
      );
      expect(text(keyRow('Web app')?.querySelector('.last-used'))).toBe('just now');
      expect(keyRow('Old iOS build')?.querySelector('.last-used--never')).not.toBeNull();
    });

    it("counts each environment's keys on its tab", () => {
      expect(text(tab('staging').closest('label'))).toBe('Staging 2 keys');
      expect(text(tab('production').closest('label'))).toBe('Production 3 keys');
    });

    it('shows a key in full, and hides it again', async () => {
      await act(() => button('Show', keyRow('Web app')).click());

      expect(text(keyRow('Web app')?.querySelector('.sdk-key__code'))).toMatch(
        /^sysdk_0d5b8e2f6a1c9347_[A-Za-z0-9_-]{43}$/,
      );

      await act(() => button('Hide', keyRow('Web app')).click());
      expect(text(keyRow('Web app')?.querySelector('.sdk-key__code'))).toContain('secret hidden');
    });

    it('copies the whole key, even while it is hidden', async () => {
      const writeText = vi.fn<(text: string) => Promise<void>>(() => Promise.resolve());
      Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });

      await act(() => button('Copy', keyRow('Marketing site')).click());
      // The label changes once the clipboard's promise settles.
      await act(() => undefined);

      expect(writeText).toHaveBeenCalledWith(expect.stringMatching(/^sysdk_9c41e07ab2d3f815_/));
      expect(button('Copied', keyRow('Marketing site'))).toBeTruthy();
    });

    it("switches to another environment's keys", async () => {
      await act(() => tab('staging').click());

      expect(keyRows().map((el) => text(el.querySelector('.sdk-key__title')))).toEqual([
        'Web app',
        'QA bot',
      ]);
    });

    it('creates a key in the environment picked, and shows its keys', async () => {
      await act(() => button('+ New key', section()).click());
      expect(select().value).toBe('production');

      await submit();
      expect(hint()).toBe('Give the key a name, such as the app it goes in.');

      await act(() => type(input('input[placeholder="Web app"]'), '  Checkout widget '));
      await act(() => type(select(), 'development'));
      await submit();

      expect(dialog()).toBeNull();
      expect(tab('development').checked).toBe(true);
      expect(keyRows().map((el) => text(el.querySelector('.sdk-key__title')))).toEqual([
        'Local dev',
        'Checkout widget',
      ]);
      expect(text(keyRow('Checkout widget')?.querySelector('.last-used'))).toBe('never');
      expect(text(row('development')?.querySelector('.keys-summary'))).toBe(
        '2 keys last used 12m ago',
      );
    });

    it('revokes a key once its name is typed', async () => {
      await act(() => button('Revoke', keyRow('Marketing site')).click());

      const compare = text(dialog()?.querySelector('.compare'));
      expect(compare).toContain('used 3d ago');
      expect(compare).toContain('refused, 401');
      expect(button('Revoke key', dialog()!).disabled).toBe(true);
      await act(() => type(input('input'), 'Marketing'));
      expect(button('Revoke key', dialog()!).disabled).toBe(true);

      await act(() => type(input('input'), 'Marketing site'));
      await submit();

      expect(dialog()).toBeNull();
      expect(keyRow('Marketing site')).toBeUndefined();
      expect(text(tab('production').closest('label'))).toBe('Production 2 keys');
    });
  });

  it('says when an environment has no keys, and offers to create the first', async () => {
    await render({ listSdkKeys: () => of([]) });

    expect(text(row('staging')?.querySelector('.keys-summary'))).toBe(
      "No keys apps can't connect until it has one",
    );
    expect(text(section().querySelector('.no-keys__title'))).toBe('No keys for Production yet');

    await act(() => button('+ Create the first key', section()).click());
    expect(dialog()).not.toBeNull();
  });

  it('offers to retry when the keys do not load', async () => {
    await render({ listSdkKeys: () => throwError(() => new Error('The API is down.')) });

    expect(text(section().querySelector('[role="alert"] span'))).toBe(
      'Could not load SDK keys. The API is down.',
    );
    expect(button('Retry', section())).toBeTruthy();
    expect(text(row('staging')?.querySelector('.keys-summary'))).toBe('…');
  });

  it('shows the empty state when there are no environments', async () => {
    await render({ listEnvironments: () => of([]) });

    expect(text(host.querySelector('app-empty-state h2'))).toBe('No environments yet');

    await act(() => button('+ New environment').click());
    expect(dialog()).not.toBeNull();
  });
});

describe('flagsOnSummary', () => {
  it('says how many flags are off', () => {
    expect(flagsOnSummary(0, 0)).toBe('no flags');
    expect(flagsOnSummary(3, 3)).toBe('all on');
    expect(flagsOnSummary(0, 3)).toBe('all off');
    expect(flagsOnSummary(1, 3)).toBe('2 off');
  });
});

function withOverrides(overrides: Partial<FlagsApi>): FlagsApi {
  const fake = TestBed.inject(FakeFlagsApi);
  return {
    listEnvironments: () => fake.listEnvironments(),
    createEnvironment: (body) => fake.createEnvironment(body),
    deleteEnvironment: (key) => fake.deleteEnvironment(key),
    listFlags: () => fake.listFlags(),
    createFlag: (body) => fake.createFlag(body),
    updateFlag: (key, body) => fake.updateFlag(key, body),
    removeFlag: (key, environment) => fake.removeFlag(key, environment),
    listSdkKeys: (environment) => fake.listSdkKeys(environment),
    createSdkKey: (environment, body) => fake.createSdkKey(environment, body),
    revokeSdkKey: (environment, id) => fake.revokeSdkKey(environment, id),
    ...overrides,
  };
}
