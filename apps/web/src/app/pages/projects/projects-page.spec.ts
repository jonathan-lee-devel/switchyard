import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import type { EnvironmentDto, ProjectDto } from '@jdevel/switchyard-common';
import { of, throwError } from 'rxjs';
import { CLOCK } from '../../clock';
import { FAKE_PROJECT, fakeFlagsApiWith, provideFakeFlagsApi } from '../../flags/fake-flags-api';
import type { FlagsApi } from '../../flags/flags-api';
import { CurrentProject, PROJECT_MEMORY } from '../../projects/current-project';
import { ProjectsPage, createdLabel, environmentTags, sortProjects } from './projects-page';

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

@Component({ template: '<h1>Project home</h1>' })
class ProjectHomeStub {}

describe('ProjectsPage', () => {
  let harness: RouterTestingHarness;
  let host: HTMLElement;

  async function render(
    url = '/projects',
    { api, project = FAKE_PROJECT }: { api?: Partial<FlagsApi>; project?: string | null } = {},
  ): Promise<void> {
    TestBed.configureTestingModule({
      providers: [
        { provide: CLOCK, useValue: () => NOW },
        { provide: PROJECT_MEMORY, useValue: null },
        provideFakeFlagsApi(0, { project }),
        ...(api ? [fakeFlagsApiWith(api)] : []),
        provideRouter([
          { path: 'projects', component: ProjectsPage },
          { path: 'projects/:project/overview', component: ProjectHomeStub },
        ]),
      ],
    });
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    // The page reloads the list as it opens, after the navigation has settled.
    await harness.fixture.whenStable();
    host = harness.fixture.nativeElement;
  }

  const settle = () => harness.fixture.whenStable();
  const rows = () => [...host.querySelectorAll<HTMLElement>('.project')];
  const row = (key: string) => rows().find((el) => text(el.querySelector('.project__key')) === key);
  const keys = () => rows().map((el) => text(el.querySelector('.project__key')));
  const dialog = () => host.querySelector<HTMLElement>('[role="dialog"]');
  const hint = () => text(host.querySelector('.modal__hint'));

  async function edit(key: string): Promise<void> {
    row(key)?.querySelector<HTMLButtonElement>('button[aria-label^="Edit"]')?.click();
    await settle();
  }

  function button(label: string, root: ParentNode = host): HTMLButtonElement {
    const found = [...root.querySelectorAll('button')].find(
      (el) => text(el)?.toLowerCase() === label.toLowerCase(),
    );
    if (!found) {
      throw new Error(`No button "${label}"`);
    }
    return found;
  }

  describe('the list', () => {
    beforeEach(() => render());

    it('lists every project by name, with its environments, flags and age', () => {
      expect(text(host.querySelector('.toolbar__count'))).toBe('3 projects on this instance');
      expect(keys()).toEqual(['admin-console', FAKE_PROJECT, 'mobile-app']);

      const web = row(FAKE_PROJECT);
      expect(text(web?.querySelector('.project__title'))).toBe('Checkout Web Current');
      expect(text(web?.querySelector('.mark'))).toBe('CW');
      expect(web?.querySelector('.mark')?.classList).toContain('mark--current');
      expect(
        [...(web?.querySelectorAll('.env-tag') ?? [])].map((tag) => [
          text(tag),
          tag.classList.contains('env-tag--production'),
        ]),
      ).toEqual([
        ['development', false],
        ['staging', false],
        ['production', true],
      ]);
      expect(text(web?.querySelector('.project__flags'))).toBe('6 flags');
      expect(text(web?.querySelector('.project__created'))).toBe('Nov 14, 2026');
      expect(text(row('mobile-app')?.querySelector('.project__title'))).toBe('Mobile App');
    });

    it('opens a project from its row, the current one marked', () => {
      expect(row('mobile-app')?.querySelector('a')?.getAttribute('href')).toBe(
        '/projects/mobile-app/overview',
      );
      expect(row(FAKE_PROJECT)?.querySelector('a')?.classList).toContain('btn--selected');
      expect(row('mobile-app')?.querySelector('a')?.classList).not.toContain('btn--selected');
    });

    it('finds projects by name or key', async () => {
      type(host.querySelector<HTMLInputElement>('.search__input')!, 'MOBILE');
      await settle();
      expect(keys()).toEqual(['mobile-app']);

      type(host.querySelector<HTMLInputElement>('.search__input')!, 'admin-c');
      await settle();
      expect(keys()).toEqual(['admin-console']);

      type(host.querySelector<HTMLInputElement>('.search__input')!, 'zzz');
      await settle();
      expect(rows()).toHaveLength(0);
      expect(text(host.querySelector('.table .notice'))).toBe('No project matches “zzz”.');
    });

    it('sorts by newest or by most flags', async () => {
      type(host.querySelector<HTMLSelectElement>('.select--filter')!, 'newest');
      await settle();
      expect(keys()).toEqual(['mobile-app', FAKE_PROJECT, 'admin-console']);

      type(host.querySelector<HTMLSelectElement>('.select--filter')!, 'flags');
      await settle();
      expect(keys()[0]).toBe(FAKE_PROJECT);
    });
  });

  describe('creating a project', () => {
    it('opens the dialog from the header, and opens the project it creates', async () => {
      await render();
      button('+ New project').click();
      await settle();

      type(dialog()!.querySelector<HTMLInputElement>('input')!, 'Payments API');
      await settle();
      expect(dialog()!.querySelector<HTMLInputElement>('.input--code')?.value).toBe('payments-api');
      expect([...dialog()!.querySelectorAll('.starts__key')].map((el) => text(el))).toEqual([
        'development',
        'staging',
        'production',
      ]);

      button('Create project').click();
      await settle();

      expect(TestBed.inject(Router).url).toBe('/projects/payments-api/overview');
    });

    it('opens the dialog for ?new=1, and drops the parameter', async () => {
      await render('/projects?new=1');
      await settle();

      expect(text(dialog()?.querySelector('h2'))).toBe('New project');
      expect(TestBed.inject(Router).url).toBe('/projects');
    });

    it('refuses a key another project has', async () => {
      await render();
      button('+ New project').click();
      await settle();

      type(dialog()!.querySelector<HTMLInputElement>('input')!, 'Mobile App');
      await settle();
      button('Create project').click();
      await settle();

      expect(hint()).toBe('A project with the key "mobile-app" already exists.');
      expect(TestBed.inject(Router).url).toBe('/projects');
    });

    it('asks for a name', async () => {
      await render();
      button('+ New project').click();
      await settle();

      button('Create project').click();
      await settle();

      expect(hint()).toBe('Give the project a name.');
    });
  });

  describe('editing a project', () => {
    beforeEach(() => render());

    it('renames a project, keeping its key', async () => {
      await edit('mobile-app');
      expect(dialog()?.querySelector<HTMLInputElement>('.key--locked')?.value).toBe('mobile-app');

      type(dialog()!.querySelector<HTMLInputElement>('input')!, 'Mobile Apps');
      await settle();
      button('Save').click();
      await settle();

      expect(dialog()).toBeNull();
      expect(text(row('mobile-app')?.querySelector('.project__title'))).toBe('Mobile Apps');
    });

    it('deletes a project once its key is typed, from the danger zone', async () => {
      await edit(FAKE_PROJECT);
      expect(text(dialog()?.querySelector('.danger__body'))).toBe(
        'Its 3 environments, 6 flags and 6 SDK keys go with it.',
      );

      button('Delete…').click();
      await settle();
      expect(text(dialog()?.querySelector('h2'))).toBe('Delete project?');
      expect(button('Delete project').disabled).toBe(true);
      expect(hint()).toBe("Can't be undone.");

      type(dialog()!.querySelector<HTMLInputElement>('.dialog-confirm input')!, FAKE_PROJECT);
      await settle();
      button('Delete project').click();
      await settle();

      expect(dialog()).toBeNull();
      expect(keys()).toEqual(['admin-console', 'mobile-app']);
      expect(TestBed.inject(CurrentProject).key()).toBeNull();
    });

    it("shows the API's answer when a save fails", async () => {
      TestBed.resetTestingModule();
      await render('/projects', {
        api: { updateProject: () => throwError(() => new Error('Database is down')) },
      });
      await edit('mobile-app');

      button('Save').click();
      await settle();

      expect(hint()).toBe('Database is down');
      expect(dialog()).not.toBeNull();
    });
  });

  it('invites you to create the first project when there are none', async () => {
    await render('/projects', { api: { listProjects: () => of([]) }, project: null });

    expect(text(host.querySelector('app-empty-state h2'))).toBe('No projects yet');
    expect(text(host.querySelector('.empty-state__docs'))).toBe('How projects work ↗');
    expect(host.querySelector('app-page-header button')).toBeNull();

    button('+ New project').click();
    await settle();
    expect(text(dialog()?.querySelector('h2'))).toBe('New project');
  });

  it('offers to retry when the list cannot load', async () => {
    let fail = true;
    await render('/projects', {
      api: {
        listProjects: () => (fail ? throwError(() => new Error('down')) : of([])),
      },
    });

    expect(text(host.querySelector('.notice--error span'))).toBe('Could not load projects. down');

    fail = false;
    button('Retry').click();
    await settle();
    expect(host.querySelector('app-empty-state')).not.toBeNull();
  });
});

function env(key: string): EnvironmentDto {
  return { key, name: key, production: false };
}

describe('environmentTags', () => {
  it('names up to three environments', () => {
    expect(environmentTags([env('a'), env('b'), env('c')])).toEqual({
      shown: [env('a'), env('b'), env('c')],
      more: 0,
    });
  });

  it('names two and counts the rest past three', () => {
    expect(environmentTags([env('a'), env('b'), env('c'), env('d')])).toEqual({
      shown: [env('a'), env('b')],
      more: 2,
    });
  });
});

function aProject(key: string, name: string, createdAt: string, flagCount: number): ProjectDto {
  return { key, name, createdAt, flagCount, environments: [], sdkKeyCount: 0 };
}

describe('sortProjects', () => {
  const projects = [
    aProject('b', 'beta', '2026-01-02T00:00:00Z', 1),
    aProject('a', 'Alpha', '2026-01-01T00:00:00Z', 1),
    aProject('c', 'gamma', '2026-01-03T00:00:00Z', 5),
  ];

  it('sorts by name ignoring case, by newest, or by most flags with ties by name', () => {
    expect(sortProjects(projects, 'name').map((p) => p.key)).toEqual(['a', 'b', 'c']);
    expect(sortProjects(projects, 'newest').map((p) => p.key)).toEqual(['c', 'b', 'a']);
    expect(sortProjects(projects, 'flags').map((p) => p.key)).toEqual(['c', 'a', 'b']);
  });
});

describe('createdLabel', () => {
  it('says today for a project created today, else the date', () => {
    expect(createdLabel(new Date(NOW - 60_000).toISOString(), NOW)).toBe('today');
    expect(createdLabel('2026-10-02T12:00:00Z', NOW)).toBe('Oct 2, 2026');
  });
});
