import { INSTANCE_NAV, PROJECT_NAV, findNavLocation, projectPageUrl } from './navigation';

describe('findNavLocation', () => {
  it('finds a project page and the project it belongs to', () => {
    const here = findNavLocation('/projects/checkout-web/flags');

    expect(here?.scope).toBe('project');
    expect(here?.scope === 'project' && here.project).toBe('checkout-web');
    expect(here?.item.label).toBe('Flags');
  });

  it('finds an instance page', () => {
    const here = findNavLocation('/projects');

    expect(here?.scope).toBe('instance');
    expect(here?.item.label).toBe('Projects');
    expect(findNavLocation('/settings')?.item.label).toBe('Settings');
  });

  it('ignores query strings, fragments and deeper segments', () => {
    expect(findNavLocation('/projects/web/flags?env=prod')?.item.path).toBe('flags');
    expect(findNavLocation('/projects/web/flags#top')?.item.path).toBe('flags');
    expect(findNavLocation('/projects/web/flags/new-checkout')?.item.path).toBe('flags');
    expect(findNavLocation('/projects?new=1')?.item.path).toBe('projects');
  });

  it('decodes the project key', () => {
    const here = findNavLocation('/projects/odd%20key/overview');

    expect(here?.scope === 'project' && here.project).toBe('odd key');
  });

  it('returns nothing for a URL outside the sidebar', () => {
    expect(findNavLocation('/')).toBeUndefined();
    expect(findNavLocation('/nowhere')).toBeUndefined();
    expect(findNavLocation('/projects/web/nowhere')).toBeUndefined();
  });

  it('uses each path once in each group', () => {
    for (const items of [PROJECT_NAV, INSTANCE_NAV]) {
      const paths = items.map((item) => item.path);

      expect(new Set(paths).size).toBe(paths.length);
    }
  });
});

describe('projectPageUrl', () => {
  it('builds the URL of a page in a project', () => {
    expect(projectPageUrl('checkout-web', 'flags')).toBe('/projects/checkout-web/flags');
  });
});
