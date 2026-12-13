const repository = 'https://github.com/jonathan-lee-devel/switchyard';

/** External destinations linked from the landing page. */
export const SITE_LINKS = {
  github: repository,
  docs: `${repository}#readme`,
  changelog: `${repository}/releases`,
  license: `${repository}/blob/main/LICENSE`,
} as const;

/** In-page anchors, shared by the header, the mobile menu and the sections they point at. */
export const SECTION_IDS = {
  features: 'features',
  signals: 'signals',
  selfHost: 'self-host',
} as const;
