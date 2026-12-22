# Releasing to npm

`@jdevel/switchyard-common` and `@jdevel/switchyard-angular-client-sdk` are published to
npm from this repository with [Changesets](https://github.com/changesets/changesets). They
are released together, always at the same version.

## Day to day

1. **Describe the change.** In the commit that changes a published package in a way its
   users would notice, add a changeset: `pnpm changeset`. Pick the bump (patch for fixes,
   minor for features, major for breaking changes; while the version is 0.x, a breaking
   change is a minor) and write a line for the changelog. Changes to the apps, tests or
   tooling need none.
2. **Push to main.** The Release workflow (`.github/workflows/release.yml`) opens or
   updates a pull request called "Version packages" that bumps the versions and writes
   `CHANGELOG.md` from the pending changesets.
3. **Merge "Version packages" to release.** The workflow runs `pnpm check`, then publishes
   each version npm doesn't have yet, tags it
   (`@jdevel/switchyard-angular-client-sdk@0.2.0`) and creates a GitHub release.

To see what a release would publish without publishing anything:
`pnpm release --dry-run`.

**Prereleases:** `pnpm changeset pre enter next` makes the next versions prereleases
(`0.2.0-next.0`), published under npm's `next` tag; `pnpm changeset pre exit` ends that.

## How publishing works

`pnpm release` builds the packages, then runs `scripts/release.mjs`. For each package
whose version isn't on npm, pnpm packs it (from `dist/` for
`@jdevel/switchyard-angular-client-sdk`, with `workspace:` and `catalog:` versions
replaced) and npm publishes the tarball. In GitHub
Actions, npm signs in with [trusted publishing](https://docs.npmjs.com/trusted-publishers)
(OIDC), so no npm token is stored anywhere, and attaches provenance to each version.

## One-time setup

Trusted publishing can only be set up for a package that already exists, so the first
version is published by hand.

1. **Use the account that owns the npm scope.** `@jdevel` is the scope of the npm user
   `jdevel`, so there is no organization to create: publish signed in as that user.
2. **Let Actions open pull requests.** In the repository's Settings → Actions → General,
   turn on "Allow GitHub Actions to create and approve pull requests".
3. **Publish the first version from your machine**, before pushing the version bump:
   ```sh
   npm login
   pnpm version-packages               # 0.0.0 → 0.1.0, writes the changelogs
   git add -A                          # the changelogs are new files
   git commit -m "Version packages"
   pnpm release --dry-run              # check what will be published
   pnpm release                        # publishes 0.1.0 and tags it
   git push --follow-tags
   ```
   The Release workflow that push starts finds 0.1.0 on npm already and publishes
   nothing. This first version has no provenance; later ones do.
4. **Add the trusted publisher** on npmjs.com, for each package: Settings → Trusted
   publishing → GitHub Actions, with owner `jonathan-lee-devel`, repository `switchyard`
   and workflow `release.yml`. Then, under Publishing access, require two-factor
   authentication and disallow tokens, so only the workflow can publish.
