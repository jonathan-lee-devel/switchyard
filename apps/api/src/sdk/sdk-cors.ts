import type { IncomingMessage } from 'node:http';
import type { CorsOptions, CorsOptionsDelegate } from '@nestjs/common';

/** Every SDK route, of every version, lives under this path. */
const SDK_PATH_PREFIX = '/api/sdk/';

/**
 * CORS for the SDK routes: apps call them from their own sites. Any origin may, as SDK
 * keys are public, and `*` never carries credentials, so a browser sends no admin cookie
 * along. The key goes in `Authorization`, which needs a preflight; a day's `maxAge` saves
 * most of them. `Retry-After` is exposed so an SDK can wait out a 429.
 */
export const SDK_CORS: CorsOptions = {
  origin: '*',
  methods: ['GET'],
  allowedHeaders: ['Authorization'],
  exposedHeaders: ['Retry-After'],
  maxAge: 86_400,
};

/** Whether a request's URL is an SDK route's, query string aside. */
export function isSdkPath(url = ''): boolean {
  return (url.split('?')[0] ?? '').startsWith(SDK_PATH_PREFIX);
}

/**
 * CORS per request: `SDK_CORS` on the SDK routes, and none anywhere else. The admin is
 * served from the API's own origin, through the web image's nginx, so its routes answer
 * no other site.
 */
export const sdkCors: CorsOptionsDelegate<IncomingMessage> = (req, callback) => {
  callback(null, isSdkPath(req.url) ? SDK_CORS : { origin: false });
};
