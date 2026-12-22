import { SDK_FLAGS_PATH, SDK_STREAM_PATH } from '@jdevel/switchyard-common';
import { isSdkPath } from './sdk-cors.js';

describe('isSdkPath', () => {
  it.each([SDK_FLAGS_PATH, SDK_STREAM_PATH, `${SDK_STREAM_PATH}?retry=1`, '/api/sdk/v2/flags'])(
    'is true for %s',
    (url) => {
      expect(isSdkPath(url)).toBe(true);
    },
  );

  it.each([
    '/api/flags',
    '/api/environments/staging/sdk-keys',
    '/api/sdk',
    '/api/sdkx/flags',
    '/sdk/v1/flags',
    '/api/flags?next=/api/sdk/v1/flags',
    undefined,
  ])('is false for %s', (url) => {
    expect(isSdkPath(url)).toBe(false);
  });
});
