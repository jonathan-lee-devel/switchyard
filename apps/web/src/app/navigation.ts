/** One destination in the admin sidebar. */
export interface NavItem {
  readonly label: string;
  /** For a project page, the path under `/projects/:project`; else the path under the shell. */
  readonly path: string;
}

/**
 * The open project's pages, in sidebar order, under `/projects/:project`. The switcher
 * above them names the project. SDK keys are managed per environment, on Environments.
 */
export const PROJECT_NAV: readonly NavItem[] = [
  { label: 'Overview', path: 'overview' },
  { label: 'Flags', path: 'flags' },
  { label: 'User attributes', path: 'user-attributes' },
  { label: 'Environments', path: 'environments' },
];

/** The instance's pages, in sidebar order, under the "Instance" group. */
export const INSTANCE_NAV: readonly NavItem[] = [
  { label: 'Projects', path: 'projects' },
  { label: 'Settings', path: 'settings' },
];

/** Where a URL is in the sidebar: a project page, with the project's key, or an instance page. */
export type NavLocation =
  | { readonly scope: 'project'; readonly project: string; readonly item: NavItem }
  | { readonly scope: 'instance'; readonly item: NavItem };

/** The sidebar item a URL such as `/projects/web/flags?x=1` belongs to, if any. */
export function findNavLocation(url: string): NavLocation | undefined {
  const segments = url
    .replace(/^\//, '')
    .split(/[?#;]/)[0]
    ?.split('/')
    .map((segment) => decodeURIComponent(segment));
  const [first = '', project, page] = segments ?? [];
  if (first === 'projects' && project) {
    const item = PROJECT_NAV.find((candidate) => candidate.path === page);
    return item ? { scope: 'project', project, item } : undefined;
  }
  const item = INSTANCE_NAV.find((candidate) => candidate.path === first);
  return item ? { scope: 'instance', item } : undefined;
}

/** The URL of the open project's page `path`, such as `/projects/web/flags`. */
export function projectPageUrl(project: string, path: string): string {
  return `/projects/${encodeURIComponent(project)}/${path}`;
}
