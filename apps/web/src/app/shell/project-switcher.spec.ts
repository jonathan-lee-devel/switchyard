import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import type { ProjectDto } from '@jdevel/switchyard-common';
import { FAKE_PROJECT, provideFakeFlagsApi } from '../flags/fake-flags-api';
import { PROJECT_MEMORY } from '../projects/current-project';
import { ProjectSwitcher, matchesProject, splitMatch } from './project-switcher';

/** An element's text with runs of whitespace collapsed. */
function text(el: Element | undefined | null): string | undefined {
  return el?.textContent?.replace(/\s+/g, ' ').trim();
}

@Component({
  imports: [ProjectSwitcher],
  template: '<app-project-switcher section="flags" />',
})
class Host {}

@Component({ template: '' })
class Blank {}

describe('ProjectSwitcher', () => {
  let harness: RouterTestingHarness;
  let host: HTMLElement;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideFakeFlagsApi(),
        { provide: PROJECT_MEMORY, useValue: null },
        provideRouter([
          { path: '', component: Host },
          { path: '**', component: Blank },
        ]),
      ],
    });
    harness = await RouterTestingHarness.create('/');
    await harness.fixture.whenStable();
    host = harness.fixture.nativeElement;
  });

  const settle = () => harness.fixture.whenStable();
  const toggle = () => host.querySelector<HTMLButtonElement>('.switcher__button')!;
  const rows = () => [...host.querySelectorAll<HTMLAnchorElement>('.switcher__row')];
  const head = () => [...host.querySelectorAll('.switcher__head span')].map((span) => text(span));
  const search = () => host.querySelector<HTMLInputElement>('.switcher__input')!;

  async function open(): Promise<void> {
    toggle().click();
    await settle();
  }

  async function typeQuery(value: string): Promise<void> {
    search().value = value;
    search().dispatchEvent(new Event('input'));
    await settle();
  }

  it('names the open project', () => {
    expect(text(host.querySelector('.switcher__name'))).toBe('Checkout Web');
    expect(text(host.querySelector('.switcher__key'))).toBe(FAKE_PROJECT);
    expect(text(host.querySelector('.mark--current'))).toBe('CW');
    expect(toggle().getAttribute('aria-expanded')).toBe('false');
  });

  it('lists every project, marking the open one, and keeps the page you are on', async () => {
    await open();

    expect(toggle().getAttribute('aria-expanded')).toBe('true');
    expect(rows().map((row) => row.getAttribute('href'))).toEqual([
      '/projects/admin-console/flags',
      `/projects/${FAKE_PROJECT}/flags`,
      '/projects/mobile-app/flags',
    ]);
    expect(rows()[1]?.getAttribute('aria-current')).toBe('page');
    expect(head()).toEqual(['Projects', '3 of 3']);
  });

  it('narrows the list as you type, highlighting the match', async () => {
    await open();
    await typeQuery('mob');

    expect(rows()).toHaveLength(1);
    expect(text(rows()[0]?.querySelector('.switcher__match'))).toBe('Mob');
    expect(head()).toEqual(['Matches', '1 of 3']);

    await typeQuery('nothing');
    expect(text(host.querySelector('.switcher__empty'))).toBe('No project matches “nothing”.');
  });

  it('opens the first match on Enter', async () => {
    await open();
    await typeQuery('admin');

    search().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    await settle();

    expect(TestBed.inject(Router).url).toBe('/projects/admin-console/flags');
  });

  it('closes on Escape, giving focus back to its button', async () => {
    await open();

    search().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await settle();

    expect(host.querySelector('.switcher__menu')).toBeNull();
    expect(document.activeElement).toBe(toggle());
  });

  it('closes on a click outside it', async () => {
    await open();

    document.body.click();
    await settle();

    expect(host.querySelector('.switcher__menu')).toBeNull();
  });

  it('links to every project and to creating one', async () => {
    await open();

    const links = [...host.querySelectorAll<HTMLAnchorElement>('.switcher__foot-link')];
    expect(links.map((link) => [text(link), link.getAttribute('href')])).toEqual([
      ['All projects →', '/projects'],
      ['+ New project', '/projects?new=1'],
    ]);
  });
});

describe('matchesProject', () => {
  const project: ProjectDto = {
    key: 'checkout-web',
    name: 'Checkout Web',
    createdAt: '2026-12-01T00:00:00Z',
    environments: [],
    flagCount: 0,
    sdkKeyCount: 0,
  };

  it('matches by name, ignoring case, or by key', () => {
    expect(matchesProject(project, '')).toBe(true);
    expect(matchesProject(project, 'WEB')).toBe(true);
    expect(matchesProject(project, 'out-w')).toBe(true);
    expect(matchesProject(project, 'api')).toBe(false);
  });
});

describe('splitMatch', () => {
  it('splits a name around the first match', () => {
    expect(splitMatch('Checkout Web', 'web')).toEqual({
      before: 'Checkout ',
      match: 'Web',
      after: '',
    });
    expect(splitMatch('Checkout Web', 'zzz')).toEqual({
      before: 'Checkout Web',
      match: '',
      after: '',
    });
  });
});
