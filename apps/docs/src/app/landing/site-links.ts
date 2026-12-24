const repository = 'https://github.com/jonathan-lee-devel/switchyard';

/** Where the site links: its own docs, and the repository's pages. */
export const SITE_LINKS = {
  github: repository,
  /** The docs on this site, which open on the Angular SDK. */
  docs: '/docs',
  angularSdk: '/docs/angular',
  selfHosting: '/docs/self-hosting',
  /** The docs pages' sources, for "Edit this page". */
  docsSource: `${repository}/blob/main/apps/docs/src/app/docs`,
  /** The compose file that runs an instance. */
  composeFile: `${repository}/blob/main/compose.production.yml`,
  changelog: `${repository}/releases`,
  license: `${repository}/blob/main/LICENSE`,
} as const;

/** In-page anchors, shared by the header, the mobile menu and the sections they point at. */
export const SECTION_IDS = {
  features: 'features',
  signals: 'signals',
  selfHost: 'self-host',
} as const;
