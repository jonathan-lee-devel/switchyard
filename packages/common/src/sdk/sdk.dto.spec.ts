import { SDK_KEY_PATTERN, SDK_KEY_PREFIX } from './sdk.dto.js';

describe('SDK_KEY_PATTERN', () => {
  const secret = 'Ab3_-'.padEnd(43, 'x');

  it('accepts a key in the form the API issues', () => {
    expect(SDK_KEY_PATTERN.test(`${SDK_KEY_PREFIX}_0123456789abcdef_${secret}`)).toBe(true);
  });

  it.each([
    ['another prefix', `cat_0123456789abcdef_${secret}`],
    ['an upper-case id', `sysdk_0123456789ABCDEF_${secret}`],
    ['a short id', `sysdk_0123456789abcde_${secret}`],
    ['a short secret', `sysdk_0123456789abcdef_${secret.slice(1)}`],
    ['a long secret', `sysdk_0123456789abcdef_${secret}x`],
    ['a secret outside base64url', `sysdk_0123456789abcdef_${secret.slice(1)}+`],
    ['surrounding text', ` sysdk_0123456789abcdef_${secret}`],
  ])('rejects %s', (_case, key) => {
    expect(SDK_KEY_PATTERN.test(key)).toBe(false);
  });
});
