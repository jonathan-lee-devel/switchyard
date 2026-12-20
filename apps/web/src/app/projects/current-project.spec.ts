import { TestBed } from '@angular/core/testing';
import { CurrentProject, INITIAL_PROJECT, PROJECT_MEMORY } from './current-project';

/** A `localStorage` stand-in. */
function memoryStorage(entries: Record<string, string> = {}) {
  const store = new Map(Object.entries(entries));
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
    removeItem: (key: string) => void store.delete(key),
  };
}

type Memory = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function create(memory: Memory | null, initial: string | null = null): CurrentProject {
  TestBed.configureTestingModule({
    providers: [
      { provide: PROJECT_MEMORY, useValue: memory },
      { provide: INITIAL_PROJECT, useValue: initial },
    ],
  });
  return TestBed.inject(CurrentProject);
}

describe('CurrentProject', () => {
  it('starts with the project remembered from the last visit', () => {
    expect(create(memoryStorage({ 'switchyard.project': 'web' })).key()).toBe('web');
  });

  it('starts with the initial project, or none', () => {
    expect(create(memoryStorage()).key()).toBeNull();
    TestBed.resetTestingModule();
    expect(create(memoryStorage(), 'web').key()).toBe('web');
  });

  it('opens a project and remembers it for the next visit', () => {
    const memory = memoryStorage();
    const current = create(memory);

    current.open('web');

    expect(current.key()).toBe('web');
    expect(current.remembered()).toBe('web');
    expect(memory.getItem('switchyard.project')).toBe('web');
  });

  it('forgets a deleted project only if it is the open or remembered one', () => {
    const current = create(memoryStorage({ 'switchyard.project': 'web' }), 'web');

    current.forget('other');
    expect(current.key()).toBe('web');

    current.forget('web');
    expect(current.key()).toBeNull();
    expect(current.remembered()).toBeNull();
  });

  it('works without storage, and when storage throws', () => {
    const current = create(null);
    current.open('web');
    expect(current.key()).toBe('web');
    expect(current.remembered()).toBeNull();

    TestBed.resetTestingModule();
    const throwing: Memory = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
      removeItem: () => {
        throw new Error('blocked');
      },
    };
    const blocked = create(throwing);
    expect(() => blocked.open('web')).not.toThrow();
    expect(blocked.remembered()).toBeNull();
    expect(() => blocked.forget('web')).not.toThrow();
  });
});
