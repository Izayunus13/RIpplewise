import { describe, expect, it } from 'vitest';
import { safeNext } from './safeNext';

describe('safeNext (open-redirect guard)', () => {
  it('keeps same-app paths', () => {
    expect(safeNext('/goals/abc')).toBe('/goals/abc');
    expect(safeNext('/transactions?category=food')).toBe('/transactions?category=food');
  });
  it('rejects absolute, protocol-relative, backslash and script URLs', () => {
    for (const bad of ['//evil.com', 'https://evil.com', 'javascript:alert(1)', '/\\evil.com', null, ''])
      expect(safeNext(bad)).toBe('/dashboard');
  });
});
