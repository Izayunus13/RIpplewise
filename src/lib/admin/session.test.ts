import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { checkCredentials, createSession, SESSION_MS, verifySession } from './session';

describe('admin session', () => {
  beforeEach(() => {
    process.env.ADMIN_USERNAME = 'boss';
    process.env.ADMIN_PASSWORD = 'secret';
  });
  afterEach(() => {
    delete process.env.ADMIN_USERNAME;
    delete process.env.ADMIN_PASSWORD;
  });

  it('checks credentials exactly', () => {
    expect(checkCredentials('boss', 'secret')).toBe(true);
    expect(checkCredentials('boss', 'Secret')).toBe(false);
    expect(checkCredentials('bos', 'ssecret')).toBe(false);
  });

  it('accepts its own token until it expires', () => {
    const t = createSession(1000);
    expect(verifySession(t, 1000)).toBe(true);
    expect(verifySession(t, 1000 + SESSION_MS)).toBe(false);
  });

  it('rejects forged, tampered and missing tokens', () => {
    const [, sig] = createSession(1000).split('.');
    expect(verifySession(`${1000 + SESSION_MS * 10}.${sig}`, 1000)).toBe(false);
    expect(verifySession('9999999999999.abc', 1000)).toBe(false);
    expect(verifySession(undefined, 1000)).toBe(false);
  });

  it('locks the panel when env is missing or the password changes', () => {
    const t = createSession(1000);
    process.env.ADMIN_PASSWORD = 'rotated';
    expect(verifySession(t, 1000)).toBe(false);
    delete process.env.ADMIN_PASSWORD;
    expect(checkCredentials('boss', '')).toBe(false);
    expect(verifySession(t, 1000)).toBe(false);
  });
});
