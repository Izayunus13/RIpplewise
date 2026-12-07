import { describe, expect, it } from 'vitest';
import { resolveRefs } from './refs';

describe('resolveRefs', () => {
  const fb = (k: string) => `your ${k}`;
  it('replaces known refs with names and unknown ones with the fallback', () => {
    expect(resolveRefs('Save for [[goal:g1]] and [[goal:zz]]!', { goal: { g1: 'Bali trip' } }, fb)).toBe('Save for Bali trip and your goal!');
    expect(resolveRefs('[[recurring:r1]] due', {}, fb)).toBe('your recurring due');
  });
  it('leaves plain text alone', () => expect(resolveRefs('Nice work', {}, fb)).toBe('Nice work'));
});
