// The self-hosting page's commands and files. They go with compose.production.yml, at the
// repository's root.

import { SITE_LINKS } from '../landing/site-links';

const compose = 'docker compose -f compose.production.yml';

export const CLONE = `git clone ${SITE_LINKS.github}.git
cd switchyard`;

export const ENV_FILE = `# For example, from: openssl rand -hex 24
POSTGRES_PASSWORD=…

# The first admin. The password needs 12 characters or more.
ADMIN_EMAIL=you@example.com
ADMIN_PASSWORD='…'`;

export const START = `${compose} up -d --build`;

export const CADDYFILE = `flags.example.com {
  reverse_proxy localhost:8080
}`;

export const BACKUP = `${compose} exec -T postgres \\
    pg_dump -U switchyard switchyard > switchyard.sql`;

export const UPGRADE = `git pull
${compose} up -d --build`;
