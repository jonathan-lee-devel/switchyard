import { flagConfig, snapshot } from '../test-helpers/fakes';
import { FlagStore } from './flag-store';

describe('FlagStore', () => {
  it('is empty and not ready until a snapshot arrives', () => {
    const store = new FlagStore();

    expect(store.ready()).toBe(false);
    expect(store.flags().size).toBe(0);
  });

  it('replaces every flag with a snapshot', () => {
    const store = new FlagStore();
    store.applySnapshot(snapshot(flagConfig('a'), flagConfig('b')));

    store.applySnapshot(snapshot(flagConfig('b', { enabled: false })));

    expect(store.ready()).toBe(true);
    expect([...store.flags().keys()]).toEqual(['b']);
    expect(store.flags().get('b')?.enabled).toBe(false);
  });

  it('adds or replaces one flag, unless the change is older than what it holds', () => {
    const store = new FlagStore();
    store.applySnapshot(snapshot(flagConfig('a', { updatedAt: '2026-12-20T11:00:00.000Z' })));

    store.applyFlag(flagConfig('a', { killed: true, updatedAt: '2026-12-20T10:00:00.000Z' }));
    expect(store.flags().get('a')?.killed).toBe(false);

    store.applyFlag(flagConfig('a', { killed: true, updatedAt: '2026-12-20T11:00:00.000Z' }));
    store.applyFlag(flagConfig('new'));
    expect(store.flags().get('a')?.killed).toBe(true);
    expect(store.flags().has('new')).toBe(true);
  });

  it('removes a flag', () => {
    const store = new FlagStore();
    store.applySnapshot(snapshot(flagConfig('a')));
    const before = store.flags();

    store.remove('missing');
    expect(store.flags()).toBe(before);

    store.remove('a');
    expect(store.flags().has('a')).toBe(false);
  });
});
