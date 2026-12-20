/**
 * A key an app's SDK connects with. It belongs to one environment of one project and
 * reads that environment's flags, nothing else. Keys are public: they ship inside apps, so the
 * admin can show one again at any time.
 */
export interface SdkKeyDto {
  /** The key's public id, the middle part of `key`. */
  id: string;
  /** Key of the project the key belongs to. */
  project: string;
  /** Key of the environment the key reads, within its project. */
  environment: string;
  /** What the admin calls it, such as `Web app`. */
  name: string;
  /** The whole key, as the SDK sends it: `sysdk_<id>_<secret>`. */
  key: string;
  /** ISO-8601. */
  createdAt: string;
  /** ISO-8601 time an app last used the key, up to a minute behind, or null for never. */
  lastUsedAt: string | null;
}

/** Body of `POST /api/projects/:project/environments/:environment/sdk-keys`. */
export interface CreateSdkKeyDto {
  name: string;
}

/** What every SDK key starts with, so secret scanners can find leaked ones. */
export const SDK_KEY_PREFIX = 'sysdk';

/** An SDK key: the prefix, a 16-hex-digit id and a 43-character base64url secret. */
export const SDK_KEY_PATTERN = /^sysdk_[0-9a-f]{16}_[A-Za-z0-9_-]{43}$/;

/** Where every route an SDK calls lives. They read the project and environment from the key. */
export const SDK_API_BASE = '/api/sdk/v1';

/** `GET`: a `FlagSnapshotDto` of the key's environment, for an app to start with. */
export const SDK_FLAGS_PATH = `${SDK_API_BASE}/flags`;

/**
 * `GET`: server-sent events for the key's environment. A `snapshot` comes first, then a
 * `flag` event each time a flag changes and a `flag-removed` event each time one leaves
 * the environment (`FlagStreamEvent`).
 */
export const SDK_STREAM_PATH = `${SDK_API_BASE}/stream`;

/**
 * How often the stream sends a comment while nothing else happens: under the ~60s idle
 * cutoff of common proxies, and often enough for an SDK to tell a dead connection from a
 * quiet one.
 */
export const SDK_STREAM_HEARTBEAT_MS = 25_000;
