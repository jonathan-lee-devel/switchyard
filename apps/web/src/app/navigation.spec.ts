import { NAV_GROUPS, findNavLocation } from './navigation';

describe('findNavLocation', () => {
  it('finds the group and item for a section URL', () => {
    const here = findNavLocation('/environments');

    expect(here?.group.label).toBe('Instance');
    expect(here?.item.label).toBe('Environments');
  });

  it('ignores query strings, fragments and deeper segments', () => {
    expect(findNavLocation('/flags?env=prod')?.item.path).toBe('flags');
    expect(findNavLocation('/flags#top')?.item.path).toBe('flags');
    expect(findNavLocation('/flags/new-checkout')?.item.path).toBe('flags');
  });

  it('returns nothing for a URL outside the sidebar', () => {
    expect(findNavLocation('/')).toBeUndefined();
    expect(findNavLocation('/nowhere')).toBeUndefined();
  });

  it('uses each path once', () => {
    const paths = NAV_GROUPS.flatMap((group) => group.items.map((item) => item.path));

    expect(new Set(paths).size).toBe(paths.length);
  });
});
