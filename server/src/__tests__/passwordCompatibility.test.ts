import { describe, expect, it } from 'vitest';
import bcrypt from 'bcryptjs';
import { hashPassword, verifyPassword } from '../utils/passwordPolicy.js';

describe('password hash compatibility', () => {
  it('accepts the correct password for existing bcrypt accounts and rejects a wrong password', async () => {
    const hash = await bcrypt.hash('Password123!', 10);
    expect(await verifyPassword(hash, 'Password123!')).toBe(true);
    expect(await verifyPassword(hash, 'incorrect-password')).toBe(false);
  });

  it('continues to create and verify Argon2id passwords', async () => {
    const hash = await hashPassword('CurrentPassword123!');
    expect(hash.startsWith('$argon2id$')).toBe(true);
    expect(await verifyPassword(hash, 'CurrentPassword123!')).toBe(true);
    expect(await verifyPassword(hash, 'incorrect-password')).toBe(false);
  });

  it('rejects malformed stored hashes', async () => {
    expect(await verifyPassword('invalid-hash', 'Password123!')).toBe(false);
  });
});
