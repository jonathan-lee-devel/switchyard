import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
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

    it('lists each environment with its flags on and its stream', () => {
      expect(rows().map((el) => text(el.querySelector('.env__key')))).toEqual([
        'development',
        'staging',
        'production',
      ]);
      expect(text(row('development')?.querySelector('.env__flags'))).toBe('6 of 6 all on');
      expect(text(row('production')?.querySelector('.env__flags'))).toBe('4 of 6 2 off');
      expect(text(row('staging')?.querySelector('.stream__path'))).toBe(
        '/api/environments/staging/stream',
      );
    });

    it('marks production', () => {
      expect(row('production')?.querySelector('.production-tag')).not.toBeNull();
      expect(row('staging')?.querySelector('.production-tag')).toBeNull();
    });

    it('copies the full stream URL', async () => {
      const writeText = vi.fn<(text: string) => Promise<void>>(() => Promise.resolve());
      Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });

      await act(() => button('Copy', row('staging')).click());
      // The label changes once the clipboard's promise settles.
      await act(() => undefined);

      expect(writeText).toHaveBeenCalledWith(
        new URL('/api/environments/staging/stream', document.baseURI).href,
      );
      expect(button('Copied', row('staging'))).toBeTruthy();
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

    it('starts every flag off unless told to copy', async () => {
      await act(() => type(input('input[placeholder="QA"]'), 'QA'));
      await submit();

      expect(text(row('qa')?.querySelector('.env__flags'))).toBe('0 of 6 all off');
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
    ...overrides,
  };
}
