import { type ComponentFixture, TestBed } from '@angular/core/testing';
import type { FlagDto } from '@jdevel/switchyard-common';
import { of, throwError } from 'rxjs';
import { CLOCK } from '../../clock';
import { fakeFlagsApiWith, provideFakeFlagsApi } from '../../flags/fake-flags-api';
import type { FlagsApi } from '../../flags/flags-api';
import { FlagsStore } from '../../flags/flags-store';
import { FlagsPage } from './flags-page';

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

describe('FlagsPage', () => {
  let fixture: ComponentFixture<FlagsPage>;
  let host: HTMLElement;

  async function render(api?: Partial<FlagsApi>): Promise<void> {
    TestBed.configureTestingModule({
      providers: [
        { provide: CLOCK, useValue: () => NOW },
        provideFakeFlagsApi(),
        ...(api ? [fakeFlagsApiWith(api)] : []),
      ],
    });
    fixture = TestBed.createComponent(FlagsPage);
    host = fixture.nativeElement;
    await fixture.whenStable();
  }

  const settle = () => fixture.whenStable();
  const rows = () => [...host.querySelectorAll<HTMLElement>('app-flag-row')];
  const row = (key: string) => rows().find((el) => el.textContent?.includes(key));
  const dialog = () => host.querySelector<HTMLElement>('[role="dialog"]');
  const hint = () => text(host.querySelector('.modal__hint'));
  const deleteButton = (key: string) =>
    row(key)?.querySelector<HTMLButtonElement>('button[aria-label^="Delete from"]');
  const pick = (environment: string) => input(`input[value="${environment}"]`).click();

  function button(label: string, root: ParentNode = host): HTMLButtonElement {
    const found = [...root.querySelectorAll('button')].find(
      (el) => text(el)?.toLowerCase() === label.toLowerCase(),
    );
    if (!found) {
      throw new Error(`No button "${label}"`);
    }
    return found;
  }

  function input(selector: string, root: ParentNode = host): HTMLInputElement {
    const found = root.querySelector<HTMLInputElement>(selector);
    if (!found) {
      throw new Error(`No input ${selector}`);
    }
    return found;
  }

  async function act(action: () => void): Promise<void> {
    action();
    fixture.detectChanges();
    await settle();
  }

  async function openFor(key: string, action: string): Promise<HTMLElement> {
    await act(() => button(action, row(key)).click());
    const open = dialog();
    if (!open) {
      throw new Error(`No dialog for ${action}`);
    }
    return open;
  }

  /** The button that picks a rule's attribute, and the options of the open menu. */
  const picker = (rule: number) =>
    dialog()!.querySelector<HTMLButtonElement>(`button[aria-label="Rule ${rule} attribute"]`)!;
  const options = () => [...host.querySelectorAll<HTMLElement>('[role="option"]')];
  const option = (value: string) =>
    options().find((el) => text(el.querySelector('.option__value')) === value)!;
  const press = (target: HTMLElement, key: string) =>
    act(() =>
      target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })),
    );

  /** What the open dialog buckets by, and could. */
  const buckets = () => {
    const select = dialog()!.querySelector<HTMLSelectElement>('.bucket__select')!;
    return { value: select.value, options: [...select.options].map((el) => el.value) };
  };

  async function pickAttribute(rule: number, name: string): Promise<void> {
    await act(() => picker(rule).click());
    await act(() => option(name).click());
  }

  async function submit(): Promise<void> {
    await act(() => dialog()?.querySelector<HTMLButtonElement>('button[type="submit"]')?.click());
  }

  async function deleteFrom(key: string): Promise<void> {
    await act(() => deleteButton(key)?.click());
    await act(() => type(input('app-delete-flag-dialog input'), key));
    await submit();
  }

  describe('list', () => {
    beforeEach(() => render());

    it('lists every flag with what it serves in production', () => {
      expect(rows()).toHaveLength(6);
      expect(text(row('checkout-v2'))).toContain('Rollout 25%');
      expect(text(row('checkout-v2'))).toContain('50% in 2d');
      expect(text(row('pricing-headline'))).toContain('34 / 33 / 33');
      expect(text(row('bulk-edit'))).toContain('plan, email');
      expect(text(row('recs-widget'))).toContain('Killed');
      expect(text(row('onboarding-tour'))).toContain('new');
    });

    it('marks the strategy each flag runs', () => {
      expect(button('Rollout', row('checkout-v2')).classList).toContain('btn--selected');
      expect(button('A/B test', row('checkout-v2')).classList).not.toContain('btn--selected');
      expect(button('Targeting', row('bulk-edit')).classList).toContain('btn--selected');
    });

    it('locks a killed flag until it is restored', () => {
      const killed = row('recs-widget');

      expect(button('Rollout', killed).disabled).toBe(true);
      const toggle = killed?.querySelector<HTMLButtonElement>('[role="switch"]');
      expect(toggle?.disabled).toBe(true);
      expect(toggle?.getAttribute('aria-checked')).toBe('false');
      expect(button('Restore', killed)).toBeTruthy();
    });

    it('shows another environment when it is picked', async () => {
      await act(() => input('input[value="development"]').click());

      expect(text(row('checkout-v2'))).toContain('On · 100%');
      expect(text(host.querySelector('[role="columnheader"]:nth-child(3)'))).toBe(
        'Serving in Development',
      );
    });

    it('filters by search and by strategy', async () => {
      await act(() => type(input('input[type="search"]'), 'PRICING'));
      expect(rows().map((el) => text(el.querySelector('.flag__key')))).toEqual([
        'pricing-headline',
      ]);

      await act(() => type(input('input[type="search"]'), ''));
      await act(() => type(host.querySelector('select')!, 'killed'));
      expect(rows()).toHaveLength(1);

      await act(() => type(input('input[type="search"]'), 'checkout'));
      expect(text(host.querySelector('.table__empty'))).toBe('No flags match.');
    });

    it('turns a flag on from its switch', async () => {
      const toggle = () => row('onboarding-tour')?.querySelector<HTMLElement>('[role="switch"]');

      await act(() => toggle()?.click());

      expect(toggle()?.getAttribute('aria-checked')).toBe('true');
      expect(text(row('onboarding-tour'))).toContain('On · 100%');
    });
  });

  it('says why the flags could not load, and retries', async () => {
    let calls = 0;
    await render({
      listFlags: () => {
        calls++;
        return throwError(() => new Error('The API is not responding (502).'));
      },
    });

    expect(text(host.querySelector('.notice--error'))).toContain(
      'Could not load flags. The API is not responding (502).',
    );
    await act(() => button('Retry').click());
    expect(calls).toBe(2);
  });

  it('offers to create the first flag when there are none', async () => {
    await render({ listFlags: () => of([] satisfies FlagDto[]) });
    expect(text(host.querySelector('app-empty-state h2'))).toBe('No flags yet');

    await act(() => button('+ New flag').click());

    expect(text(dialog()?.querySelector('h2'))).toBe('New flag');
  });

  describe('new flag', () => {
    beforeEach(async () => {
      await render();
      await act(() => button('+ New flag').click());
    });

    it('creates a flag keyed from its name, off in production', async () => {
      type(input('input[placeholder="Onboarding tour"]'), 'Dark mode');
      await act(() => undefined);
      expect(input('input.input--code').value).toBe('dark-mode');

      await submit();

      expect(dialog()).toBeNull();
      expect(text(row('dark-mode'))).toContain('Off');
    });

    it('explains what is missing instead of creating', async () => {
      await submit();
      expect(hint()).toBe('Give the flag a name.');

      await act(() => type(input('input[placeholder="Onboarding tour"]'), 'Checkout'));
      await act(() => type(input('input.input--code'), 'checkout-v2'));
      await submit();

      expect(hint()).toBe('A flag with the key "checkout-v2" already exists.');
      expect(dialog()).not.toBeNull();
    });

    it('asks for the values of a variant flag', async () => {
      await act(() => type(input('input[placeholder="Onboarding tour"]'), 'Hero copy'));
      await act(() => input('input[value="variants"]').click());
      await submit();
      expect(hint()).toBe('Fill in every value, or remove the empty ones.');

      await act(() => type(input('input[aria-label="Control value"]'), 'Short'));
      await act(() => type(input('input[aria-label="Value 2"]'), 'Long'));
      await submit();

      expect(text(row('hero-copy'))).toContain('2 variants');
    });
  });

  describe('gradual rollout', () => {
    beforeEach(() => render());

    it('keeps started steps fixed and saves a new schedule', async () => {
      const open = await openFor('checkout-v2', 'Rollout');

      expect(text(open.querySelector('.readout__percentage'))).toBe('25%');
      expect(open.querySelectorAll('input[type="number"]')).toHaveLength(2);

      await act(() => type(input('input[aria-label="Step 3 percentage"]'), '60'));
      await submit();

      expect(dialog()).toBeNull();
      expect(text(row('checkout-v2'))).toContain('60% in 2d');
    });

    it('refuses percentages that go down', async () => {
      await openFor('checkout-v2', 'Rollout');

      await act(() => type(input('input[aria-label="Step 3 percentage"]'), '20'));
      await submit();

      expect(hint()).toBe('Each step needs a higher percentage than the one before.');
    });

    it('pauses a running rollout', async () => {
      await openFor('checkout-v2', 'Rollout');

      await act(() => button('Pause').click());

      expect(text(row('checkout-v2'))).toContain('paused');
    });

    it('resumes a paused rollout', async () => {
      await openFor('checkout-v2', 'Rollout');
      await act(() => button('Pause').click());

      const open = await openFor('checkout-v2', 'Rollout');
      expect(text(open.querySelector('.dialog-badge'))).toBe('Paused');
      await act(() => button('Resume').click());

      expect(text(row('checkout-v2'))).toContain('50% in 2d');
    });

    it('starts a rollout on a flag that serves everyone, replacing that', async () => {
      const open = await openFor('search-backend-v2', 'Rollout');

      expect(text(open.querySelector('.dialog-badge'))).toBe('New');
      await submit();

      expect(text(row('search-backend-v2'))).toContain('Rollout 10%');
    });
  });

  describe('A/B test', () => {
    beforeEach(() => render());

    it('needs weights that total 100', async () => {
      await openFor('pricing-headline', 'A/B test');

      await act(() => type(input('input[aria-label="Variant A weight"]'), '50'));
      expect(hint()).toBe('Weights total 116%');
      await submit();
      expect(hint()).toBe('Weights add up to 116%. Make them 100.');

      await act(() => button('Split evenly').click());
      await submit();
      expect(dialog()).toBeNull();
    });

    it('adds a variant to a variant flag', async () => {
      await openFor('pricing-headline', 'A/B test');

      await act(() => button('+ Add variant').click());
      await act(() => type(input('input[aria-label="Variant D value"]'), 'Flags, live'));
      await act(() => button('Split evenly').click());
      await submit();

      expect(text(row('pricing-headline'))).toContain('25 / 25 / 25 / 25');
      expect(text(row('pricing-headline'))).toContain('4 variants');
    });

    it('ships the winner to everyone', async () => {
      await openFor('pricing-headline', 'A/B test');

      await act(() => button('Pick winner').click());
      await act(() => button('Ship', dialog()!.querySelectorAll('.variant')[2]).click());

      expect(text(row('pricing-headline'))).toContain('On · 100%');
    });

    it('tests false against true on a boolean flag', async () => {
      const open = await openFor('search-backend-v2', 'A/B test');

      expect(open.querySelector('input[aria-label="Variant A value"]')).toBeNull();
      expect(text(open.querySelector('.variant__fixed'))).toBe('false');
      await submit();

      expect(text(row('search-backend-v2'))).toContain('50 / 50');
    });
  });

  describe('targeting', () => {
    beforeEach(() => render());

    it('turns typed values into chips and saves the rules', async () => {
      await openFor('bulk-edit', 'Targeting');
      const values = input('input[aria-label="Rule 2 values"]');

      type(values, 'acme.dev');
      await act(() =>
        values.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true })),
      );
      expect(text(dialog()!.querySelectorAll('.rule')[1])).toContain('acme.dev');

      await act(() => button('+ Add rule').click());
      await pickAttribute(3, 'country');
      // A value still being typed counts when saving.
      await act(() => type(input('input[aria-label="Rule 3 values"]'), 'NZ'));
      await submit();

      expect(dialog()).toBeNull();
      expect(text(row('bulk-edit'))).toContain('3 rules');
      expect(text(row('bulk-edit'))).toContain('plan, email, country');
    });

    it('needs an attribute and a value in every rule', async () => {
      await openFor('bulk-edit', 'Targeting');

      await act(() => button('+ Add rule').click());
      await submit();
      expect(hint()).toBe('Every rule needs an attribute.');

      await pickAttribute(3, 'plan');
      await submit();
      expect(hint()).toBe('Every rule needs at least one value.');
    });

    it('reorders rules, since the first match wins', async () => {
      await openFor('bulk-edit', 'Targeting');

      await act(() =>
        dialog()?.querySelector<HTMLButtonElement>('[aria-label="Move rule 2 up"]')?.click(),
      );

      expect(text(picker(1))).toBe('email');
    });

    it("offers exactly the project's attributes, and says what each is", async () => {
      await openFor('bulk-edit', 'Targeting');
      await act(() => picker(1).click());

      expect(options().map((el) => text(el.querySelector('.option__value')))).toEqual([
        'userId',
        'email',
        'plan',
        'country',
        'betaTester',
      ]);
      expect(text(option('plan').querySelector('.option__detail'))).toBe(
        'Billing plan, from the plan claim',
      );
      expect(option('plan').getAttribute('aria-selected')).toBe('true');
      const manage = dialog()!.querySelector('a');
      expect(text(manage)).toBe('Manage attributes ↗');
      expect(manage?.getAttribute('href')).toBe('/projects/checkout-web/user-attributes');
      expect(manage?.target).toBe('_blank');
    });

    it('picks an attribute with the keyboard, and Escape closes only the menu', async () => {
      await openFor('bulk-edit', 'Targeting');

      await press(picker(1), 'ArrowDown');
      expect(picker(1).getAttribute('aria-activedescendant')).toBe(option('plan').id);
      await press(picker(1), 'ArrowDown');
      await press(picker(1), 'Enter');
      expect(text(picker(1))).toBe('country');
      expect(options()).toHaveLength(0);

      await press(picker(1), 'ArrowDown');
      await press(picker(1), 'b');
      expect(picker(1).getAttribute('aria-activedescendant')).toBe(option('betaTester').id);
      await press(picker(1), 'Escape');
      expect(options()).toHaveLength(0);
      expect(dialog()).not.toBeNull();
      expect(text(picker(1))).toBe('country');
    });

    it("suggests an attribute's known values, and takes others", async () => {
      await openFor('bulk-edit', 'Targeting');
      const values = input('input[aria-label="Rule 1 values"]');
      const chips = () =>
        [...dialog()!.querySelectorAll('.rule')[0].querySelectorAll('.dialog-chip')].map(text);

      await act(() => values.dispatchEvent(new Event('focus')));
      expect(options().map(text)).toEqual(['free', 'pro', 'business', 'enterprise']);
      expect(option('enterprise').getAttribute('aria-selected')).toBe('true');

      await act(() => option('pro').click());
      await act(() => option('business').click());
      expect(chips()).toEqual(['enterprise', 'pro']);

      await act(() => type(values, 'fr'));
      expect(options().map(text)).toEqual(['free']);
      // Enter adds what was typed unless the arrows moved to a suggestion.
      await press(values, 'Enter');
      expect(chips()).toEqual(['enterprise', 'pro', 'fr']);

      await press(values, 'ArrowDown');
      await press(values, 'Enter');
      expect(chips()).toEqual(['enterprise', 'pro', 'fr', 'free']);
    });

    it('suggests nothing for an attribute that can be anything', async () => {
      await openFor('bulk-edit', 'Targeting');

      await act(() => input('input[aria-label="Rule 2 values"]').dispatchEvent(new Event('focus')));

      expect(options()).toHaveLength(0);
    });
  });

  describe('bucket by', () => {
    it("offers the project's attributes, and starts on userId", async () => {
      await render();
      await openFor('search-backend-v2', 'Rollout');

      expect(buckets()).toEqual({
        value: 'userId',
        options: ['userId', 'email', 'plan', 'country', 'betaTester'],
      });
    });

    it('starts on the first attribute in a project without userId', async () => {
      await render({
        listUserAttributes: () => of([{ name: 'orgId', description: '', values: [] }]),
      });
      await openFor('search-backend-v2', 'A/B test');

      expect(buckets()).toEqual({ value: 'orgId', options: ['orgId'] });
    });
  });

  describe('kill switch', () => {
    it('kills only once the key is typed, and restores', async () => {
      await render();
      await openFor('checkout-v2', 'Kill');
      const kill = button('Kill flag', dialog()!);

      expect(kill.disabled).toBe(true);
      expect(text(dialog())).toContain('true for 25% of users');

      await act(() => type(input('app-kill-dialog input'), 'checkout-v2'));
      expect(kill.disabled).toBe(false);
      await submit();

      expect(dialog()).toBeNull();
      expect(text(row('checkout-v2'))).toContain('Killed');

      await act(() => button('Restore', row('checkout-v2')).click());
      expect(text(row('checkout-v2'))).toContain('Rollout 25%');
    });

    it("shows the API's error and stays open when the change fails", async () => {
      await render({ updateFlag: () => throwError(() => new Error('The API is down.')) });
      await openFor('checkout-v2', 'Kill');

      await act(() => type(input('app-kill-dialog input'), 'checkout-v2'));
      await submit();

      expect(hint()).toBe('The API is down.');
      expect(text(row('checkout-v2'))).toContain('Rollout 25%');
    });
  });

  describe('delete', () => {
    it('takes a flag out of the environment only once its key is typed', async () => {
      await render();
      await act(() => deleteButton('checkout-v2')?.click());

      expect(deleteButton('checkout-v2')?.getAttribute('aria-label')).toBe(
        'Delete from Production: New checkout flow',
      );
      expect(button('Delete flag', dialog()!).disabled).toBe(true);
      expect(text(dialog())).toContain('Development, Staging keep it.');

      await act(() => type(input('app-delete-flag-dialog input'), 'checkout-v2'));
      await submit();

      expect(dialog()).toBeNull();
      expect(row('checkout-v2')).toBeUndefined();
      expect(rows()).toHaveLength(5);

      await act(() => pick('staging'));
      expect(row('checkout-v2')).toBeDefined();
    });

    it('deletes the flag with its last environment', async () => {
      await render();
      await deleteFrom('bulk-edit');
      await act(() => pick('staging'));
      await deleteFrom('bulk-edit');
      await act(() => pick('development'));
      await act(() => deleteButton('bulk-edit')?.click());

      expect(text(dialog())).toContain('It is in no other environment');
      await act(() => type(input('app-delete-flag-dialog input'), 'bulk-edit'));
      await submit();

      expect(
        TestBed.inject(FlagsStore)
          .flags()
          .map((flag) => flag.key),
      ).not.toContain('bulk-edit');
    });

    it("shows the API's error and keeps the flag when deleting fails", async () => {
      await render({ removeFlag: () => throwError(() => new Error('The API is down.')) });
      await deleteFrom('checkout-v2');

      expect(hint()).toBe('The API is down.');
      expect(row('checkout-v2')).toBeDefined();
    });

    it('says when an environment has no flags', async () => {
      await render();
      await act(() => {
        void TestBed.inject(FlagsStore).createEnvironment({
          key: 'qa',
          name: 'QA',
          production: false,
          copyFrom: null,
        });
      });
      await act(() => pick('qa'));

      expect(rows()).toHaveLength(0);
      expect(text(host.querySelector('.table__empty'))).toBe(
        'No flags in QA. New flags are added to every environment.',
      );
    });
  });
});
