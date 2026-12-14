import { trustProxyFrom } from './trust-proxy.js';

describe('trustProxyFrom', () => {
  it('trusts no proxy unless told to', () => {
    expect(trustProxyFrom({})).toBe(false);
    expect(trustProxyFrom({ TRUST_PROXY: '' })).toBe(false);
    expect(trustProxyFrom({ TRUST_PROXY: ' false ' })).toBe(false);
  });

  it('trusts every proxy for true', () => {
    expect(trustProxyFrom({ TRUST_PROXY: 'true' })).toBe(true);
  });

  it('passes a list of addresses and subnets through', () => {
    expect(trustProxyFrom({ TRUST_PROXY: 'uniquelocal, 100.64.0.0/10' })).toBe(
      'uniquelocal, 100.64.0.0/10',
    );
  });
});
