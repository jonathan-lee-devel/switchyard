import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { CLOCK } from '../../clock';
import { fakeFlagsApiWith, provideFakeFlagsApi } from '../../flags/fake-flags-api';
import type { FlagsApi } from '../../flags/flags-api';
import { UserAttributesPage } from './user-attributes-page';

const NOW = Date.parse('2026-12-14T12:00:00Z');

/** An element's text with runs of whitespace collapsed. */
function text(el: Element | undefined | null): string | undefined {
  return el?.textContent?.replace(/\s+/g, ' ').trim();
}

/** The text of each element directly in `el`, which sit apart on screen. */
function parts(el: Element | undefined | null): (string | undefined)[] {
  return [...(el?.children ?? [])].map(text);
}

describe('UserAttributesPage', () => {
  let fixture: ComponentFixture<UserAttributesPage>;
  let host: HTMLElement;

  async function render(api?: Partial<FlagsApi>): Promise<void> {
    TestBed.configureTestingModule({
      providers: [
        { provide: CLOCK, useValue: () => NOW },
        provideFakeFlagsApi(),
        ...(api ? [fakeFlagsApiWith(api)] : []),
      ],
    });
    fixture = TestBed.createComponent(UserAttributesPage);
    host = fixture.nativeElement;
    await fixture.whenStable();
  }

  const rows = () => [...host.querySelectorAll<HTMLElement>('.attribute')];
  const row = (name: string) =>
    rows().find((el) => text(el.querySelector('.attribute__name')) === name);
  const names = () => rows().map((el) => text(el.querySelector('.attribute__name')));
  const dialog = () => host.querySelector<HTMLElement>('[role="dialog"]');
  const hint = () => text(host.querySelector('.modal__hint'));

  function button(label: string, root: ParentNode | undefined | null = host): HTMLButtonElement {
    const found = [...(root?.querySelectorAll('button') ?? [])].find((el) => text(el) === label);
    if (!found) {
      throw new Error(`No button "${label}"`);
    }
    return found;
  }

  /** The dialog's control labelled `label`. */
  function field(label: string): HTMLInputElement {
    const found =
      dialog()?.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`) ??
      [...(dialog()?.querySelectorAll('label') ?? [])]
        .find((el) => text(el.querySelector('.field__label')) === label)
        ?.querySelector('input');
    if (!found) {
      throw new Error(`No field "${label}"`);
    }
    return found;
  }

  async function act(action: () => void): Promise<void> {
    action();
    fixture.detectChanges();
    await fixture.whenStable();
  }

  const type = (target: HTMLInputElement, value: string) =>
    act(() => {
      target.value = value;
      target.dispatchEvent(new Event('input'));
    });

  const submit = () =>
    act(() => dialog()?.querySelector<HTMLButtonElement>('button[type="submit"]')?.click());

  it('lists each attribute with its known values and the flags that use it', async () => {
    await render();

    expect(names()).toEqual(['userId', 'email', 'plan', 'country', 'betaTester']);
    const usage = (name: string) => row(name)?.querySelector('.attribute__usage');
    expect(parts(usage('userId'))).toEqual(['2 flags', 'rollout, A/B test']);
    expect(parts(usage('plan'))).toEqual(['1 flag', 'targeting']);
    expect(text(usage('country'))).toBe('No flags yet');
    expect(text(row('email')?.querySelector('.attribute__values'))).toBe('Any value');
    expect(parts(row('betaTester')?.querySelector('.attribute__values'))).toEqual([
      'true',
      'false',
    ]);
    expect(text(host.querySelector('app-page-header p'))).toContain(
      'Flags in Checkout Web can only target the attributes listed here.',
    );
  });

  describe('new attribute', () => {
    beforeEach(async () => {
      await render();
      await act(() => button('+ New attribute').click());
    });

    it('creates one, counting a value still being typed', async () => {
      await type(field('Name'), ' orgRole ');
      await type(field('Description'), 'From the org claim');
      const values = field('Known values');
      await type(values, 'admin');
      await act(() =>
        values.dispatchEvent(new KeyboardEvent('keydown', { key: ',', cancelable: true })),
      );
      await type(values, 'member');
      await submit();

      expect(dialog()).toBeNull();
      expect(names().at(-1)).toBe('orgRole');
      expect(parts(row('orgRole')?.querySelector('.attribute__values'))).toEqual([
        'admin',
        'member',
      ]);
    });

    it('needs a name the project does not have, though case counts', async () => {
      await submit();
      expect(hint()).toBe('Give the attribute a name.');

      await type(field('Name'), '..');
      expect(hint()).toBe('A name needs at least one letter or digit.');

      await type(field('Name'), 'plan');
      expect(hint()).toBe('The project already has an attribute named "plan".');

      await type(field('Name'), 'Plan');
      await submit();
      expect(dialog()).toBeNull();
      expect(names()).toContain('Plan');
    });
  });

  it('edits the description and known values, but not the name', async () => {
    await render();
    await act(() => button('Edit', row('plan')).click());

    expect(text(dialog()?.querySelector('.modal__subtitle'))).toBe('plan · used by 1 flag');
    expect(field('Name').readOnly).toBe(true);
    await type(field('Description'), 'Billing plan');
    await act(() =>
      dialog()?.querySelector<HTMLButtonElement>('[aria-label="Remove free"]')?.click(),
    );
    await submit();

    expect(dialog()).toBeNull();
    expect(parts(row('plan')?.querySelector('.attribute__about'))).toEqual([
      'plan',
      'Billing plan',
    ]);
    expect(parts(row('plan')?.querySelector('.attribute__values'))).toEqual([
      'pro',
      'business',
      'enterprise',
    ]);
  });

  describe('delete', () => {
    it('deletes an attribute no flag uses', async () => {
      await render();
      await act(() => button('Delete', row('country')).click());
      await submit();

      expect(dialog()).toBeNull();
      expect(names()).toEqual(['userId', 'email', 'plan', 'betaTester']);
    });

    it('names the flags to change first while any uses it', async () => {
      await render();
      await act(() => button('Delete', row('plan')).click());

      expect(text(dialog()?.querySelector('h2'))).toBe("Can't delete this yet");
      expect(parts(dialog()?.querySelector('.user__flag'))).toEqual([
        'Bulk flag editor',
        'bulk-edit',
      ]);
      expect(text(dialog()?.querySelector('.user__uses'))).toBe('Targeting in production');
      expect(dialog()?.querySelector('button[type="submit"]')).toBeNull();

      await act(() => button('Close', dialog()).click());
      expect(names()).toContain('plan');
    });

    it("shows the API's refusal, for a flag changed since the page loaded", async () => {
      await render({
        deleteUserAttribute: () =>
          throwError(() => new Error('Flags still use "country": geo. Take it out of them first.')),
      });
      await act(() => button('Delete', row('country')).click());
      await submit();

      expect(hint()).toBe('Flags still use "country": geo. Take it out of them first.');
      expect(names()).toContain('country');
    });
  });

  it('offers to add the first attribute when there are none', async () => {
    await render({ listUserAttributes: () => of([]) });

    expect(text(host.querySelector('app-empty-state h2'))).toBe('No user attributes yet');
    await act(() => button('+ New attribute').click());
    expect(dialog()).not.toBeNull();
  });

  it('offers to retry when they do not load', async () => {
    await render({ listUserAttributes: () => throwError(() => new Error('The API is down.')) });

    expect(text(host.querySelector('[role="alert"] span'))).toBe(
      'Could not load user attributes. The API is down.',
    );
    expect(button('Retry')).toBeTruthy();
  });
});
