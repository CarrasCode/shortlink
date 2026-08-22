import { buildPublicUrl } from './create-link-url';

describe('buildPublicUrl', () => {
  it('normalizes the origin and encodes the code as one path segment', () => {
    expect(buildPublicUrl(' a/b ', 'https://short.example:443/landing')).toBeNull();
    expect(buildPublicUrl('a b?c', 'https://short.example:443/landing')).toBe(
      'https://short.example/a%20b%3Fc',
    );
  });

  it('rejects unsafe or unusable codes', () => {
    expect(buildPublicUrl('')).toBeNull();
    expect(buildPublicUrl('..')).toBeNull();
    expect(buildPublicUrl('a\\b')).toBeNull();
    expect(buildPublicUrl('a\u0000b')).toBeNull();
  });
});
