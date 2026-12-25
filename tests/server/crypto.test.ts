import { beforeEach, expect, test } from 'vitest';
import { equal, hash, randomToken, seal, unseal } from '../../lib/server/crypto.ts';

beforeEach(() => {
  process.env.APP_SECRET = 'only-for-tests-0123456789-0123456789';
});

test('what is sealed comes back, and never looks the same twice', () => {
  const [one, two] = [seal('Grüße 🎁', 'letters'), seal('Grüße 🎁', 'letters')];
  expect(one).toMatch(/^v1\.[\w-]+$/);
  expect(one).not.toBe(two);
  expect(unseal(one, 'letters')).toBe('Grüße 🎁');
  expect(unseal(two, 'letters')).toBe('Grüße 🎁');
  expect(unseal(seal('', 'letters'), 'letters')).toBe('');
});

test('sealed for one thing is no good for another', () => {
  expect(unseal(seal('secret', 'tokens of mailbox 1'), 'tokens of mailbox 2')).toBeNull();
});

test('another APP_SECRET opens nothing', () => {
  const sealed = seal('secret', 'letters');
  process.env.APP_SECRET = 'another-secret-0123456789-0123456789';
  expect(unseal(sealed, 'letters')).toBeNull();
});

test('changing any part of it is noticed', () => {
  const sealed = seal('secret', 'letters');
  const bytes = Buffer.from(sealed.slice(3), 'base64url');
  for (let index = 0; index < bytes.length; index++) {
    const changed = Buffer.from(bytes);
    changed[index]! ^= 1;
    expect(unseal(`v1.${changed.toString('base64url')}`, 'letters')).toBeNull();
  }
  for (const broken of ['', 'v1', 'v1.', 'v2.' + sealed.slice(3), sealed.slice(0, 20), 'v1.%%%', 'nonsense']) {
    expect(unseal(broken, 'letters')).toBeNull();
  }
});

test('without a long enough APP_SECRET nothing is sealed or opened', () => {
  const sealed = seal('secret', 'letters');
  for (const secret of ['', 'short', 'x'.repeat(31)]) {
    process.env.APP_SECRET = secret;
    expect(() => seal('secret', 'letters')).toThrow('APP_SECRET');
    expect(() => unseal(sealed, 'letters')).toThrow('APP_SECRET');
  }
});

test('random tokens are long and all different', () => {
  const tokens = Array.from({ length: 200 }, randomToken);
  for (const token of tokens) expect(token).toMatch(/^[\w-]{43}$/);
  expect(new Set(tokens).size).toBe(200);
});

test('hash makes the PKCE challenge from the example in the standard (RFC 7636, appendix B)', () => {
  expect(hash('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')).toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
});

test('equal compares any two texts', () => {
  expect(equal('same', 'same')).toBe(true);
  expect(equal('same', 'Same')).toBe(false);
  expect(equal('same', 'same but longer')).toBe(false);
  expect(equal('', '')).toBe(true);
});
