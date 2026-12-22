const repository = 'https://github.com/jonathan-lee-devel/switchyard';

/** Where the site links: its own docs, and the repository's pages. */
export const SITE_LINKS = {
  github: repository,
  /** The Angular SDK's docs, on this site. */
  docs: '/docs/angular',
  /** The docs page's source, for "Edit this page". */
  docsSource: `${repository}/blob/main/apps/docs/src/app/docs/angular-sdk-page.html`,
  changelog: `${repository}/releases`,
  license: `${repository}/blob/main/LICENSE`,
} as const;

/** In-page anchors, shared by the header, the mobile menu and the sections they point at. */
export const SECTION_IDS = {
  features: 'features',
  signals: 'signals',
  selfHost: 'self-host',
} as const;
