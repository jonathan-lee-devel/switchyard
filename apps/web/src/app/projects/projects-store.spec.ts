import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { throwError } from 'rxjs';
import { FAKE_PROJECT, fakeFlagsApiWith, provideFakeFlagsApi } from '../flags/fake-flags-api';
import { CurrentProject, PROJECT_MEMORY } from './current-project';
import { ProjectsStore, projectInitials } from './projects-store';

const settle = () => TestBed.inject(ApplicationRef).whenStable();

describe('ProjectsStore', () => {
  let store: ProjectsStore;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [provideFakeFlagsApi(), { provide: PROJECT_MEMORY, useValue: null }],
    });
    store = TestBed.inject(ProjectsStore);
    await settle();
  });

  it('loads every project and knows the open one', () => {
    expect(store.status()).toBe('ready');
    expect(store.projects().map((project) => project.key)).toEqual([
      'admin-console',
      FAKE_PROJECT,
      'mobile-app',
    ]);
    expect(store.current()?.name).toBe('Checkout Web');
  });

  it('adds a created project in name order', async () => {
    await store.create({ key: 'billing', name: 'Billing' });

    expect(store.projects().map((project) => project.key)).toEqual([
      'admin-console',
      'billing',
      FAKE_PROJECT,
      'mobile-app',
    ]);
  });

  it('renames a project and keeps the list in name order', async () => {
    await store.update('mobile-app', { name: 'Android app' });

    expect(store.projects().map((project) => project.name)).toEqual([
      'Admin Console',
      'Android app',
      'Checkout Web',
    ]);
  });

  it('drops a deleted project and stops opening it', async () => {
    await store.remove(FAKE_PROJECT);

    expect(store.projects().map((project) => project.key)).not.toContain(FAKE_PROJECT);
    expect(TestBed.inject(CurrentProject).key()).toBeNull();
    expect(store.current()).toBeNull();
  });
});

describe('ProjectsStore when the list cannot load', () => {
  it('reports the error', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideFakeFlagsApi(),
        fakeFlagsApiWith({ listProjects: () => throwError(() => new Error('down')) }),
      ],
    });
    const store = TestBed.inject(ProjectsStore);
    await settle();

    expect(store.status()).toBe('error');
    expect(store.loadError()).toBe('down');
    expect(store.projects()).toEqual([]);
  });
});

describe('projectInitials', () => {
  it.each([
    ['Checkout Web', 'CW'],
    ['payments-api', 'PA'],
    ['Admin', 'AD'],
    ['  ', '?'],
  ])('makes %s into %s', (name, initials) => {
    expect(projectInitials(name)).toBe(initials);
  });
});
