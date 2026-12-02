import crypto from 'node:crypto';
import argon2 from 'argon2';
import { env } from '../config/env.js';

const ARGON2_OPTIONS: argon2.Options & { raw?: false } = {
  type: argon2.argon2id,
  memoryCost: 65536, // 64 MiB
  timeCost: 3,
  parallelism: 1,
};

// Precomputed dummy Argon2id hash used to equalize timing when a user is not found on login
const DUMMY_PASSWORD_HASH =
  '$argon2id$v=19$m=65536,t=3,p=1$c29tZXNhbHRmb3J0aW1pbmc$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';

export async function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, ARGON2_OPTIONS);
}

export async function verifyPassword(hash: string, password: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, password);
  } catch {
    return false;
  }
}

export async function verifyDummyPassword(password: string): Promise<void> {
  try {
    await argon2.verify(DUMMY_PASSWORD_HASH, password);
  } catch {
    // Ignore format mismatch; ensures Argon2 work is performed
  }
}

export function generateRandomToken(byteLength = 32): string {
  return crypto.randomBytes(byteLength).toString('base64url');
}

export function hashVerificationToken(token: string): string {
  return crypto.createHmac('sha256', env.TOKEN_HMAC_SECRET).update(token).digest('hex');
}

export function hashSessionToken(token: string): string {
  return crypto.createHmac('sha256', env.SESSION_SECRET).update(token).digest('hex');
}

const ENTITY_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/**
 * Generates a cryptographically random human-readable identity code:
 * PT-YYYY-XXXXXX for patients or DR-YYYY-XXXXXX for doctors.
 */
export function generateUniqueEntityCode(prefix: 'PT' | 'DR'): string {
  const year = new Date().getUTCFullYear();
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += ENTITY_CODE_ALPHABET[crypto.randomInt(0, ENTITY_CODE_ALPHABET.length)];
  }
  return `${prefix}-${year}-${suffix}`;
}

export function safeEqualHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}
