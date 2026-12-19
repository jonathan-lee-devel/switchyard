/** One destination in the admin sidebar. `path` is the route path under the shell. */
export interface NavItem {
  readonly label: string;
  readonly path: string;
}

export interface NavGroup {
  readonly label: string;
  readonly items: readonly NavItem[];
}

/** The admin sidebar, in display order. The routes in `app.routes.ts` use the same paths. */
export const NAV_GROUPS: readonly NavGroup[] = [
  {
    label: 'Instance',
    items: [
      { label: 'Overview', path: 'overview' },
      { label: 'Flags', path: 'flags' },
      // SDK keys are managed per environment, on the Environments page.
      { label: 'Environments', path: 'environments' },
    ],
  },
  {
    label: 'System',
    items: [{ label: 'Settings', path: 'settings' }],
  },
];

/** The group and item a URL such as `/flags?x=1` belongs to, if any. */
export function findNavLocation(url: string): { group: NavGroup; item: NavItem } | undefined {
  const [firstSegment = ''] = url.replace(/^\//, '').split(/[/?#;]/);
  for (const group of NAV_GROUPS) {
    const item = group.items.find((candidate) => candidate.path === firstSegment);
    if (item) {
      return { group, item };
    }
  }
  return undefined;
}
