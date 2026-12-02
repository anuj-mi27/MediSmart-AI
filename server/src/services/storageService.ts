import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { env } from '../config/env.js';
import { AppError } from '../utils/httpError.js';

/**
 * Private Storage Architecture (Phase 7)
 * ---------------------------------------------------------------------------
 * In local development and automated tests, medical documents are stored inside
 * a private directory completely outside Vite/Express public folders using random
 * UUID storage identifiers (`rec_<uuid>.bin`). Original filenames are never
 * used as storage paths and files are never exposed via static middleware.
 *
 * Production Replacement Path:
 * Implement this `PrivateStorageProvider` contract backed by a private cloud
 * object bucket (e.g., AWS S3 / Google Cloud Storage / Azure Blob Storage)
 * with server-side KMS encryption and Block Public Access enabled. Keep all
 * document delivery proxied through authenticated `/download` endpoints or
 * short-lived server-authorized streams after RBAC + ownership/consent checks.
 */
export interface PrivateStorageProvider {
  saveFile(buffer: Buffer): Promise<{ storageKey: string }>;
  readFile(storageKey: string): Promise<Buffer>;
  deleteFile(storageKey: string): Promise<void>;
}

const STORAGE_KEY_REGEX = /^rec_[a-f0-9-]{36}\.bin$/;

function getStorageRoot(): string {
  if (process.env.PRIVATE_STORAGE_DIR?.trim()) {
    return path.resolve(process.env.PRIVATE_STORAGE_DIR.trim());
  }
  if (process.env.VERCEL === '1') {
    return path.join(os.tmpdir(), 'medismart-private-storage');
  }
  const dirName = env.NODE_ENV === 'test' ? '.private_storage_test' : '.private_storage';
  return path.resolve(process.cwd(), dirName);
}

function resolveSafeStoragePath(storageKey: string): string {
  if (!STORAGE_KEY_REGEX.test(storageKey)) {
    throw new AppError(400, 'Invalid private storage key.', 'INVALID_STORAGE_KEY');
  }
  const root = getStorageRoot();
  const target = path.resolve(root, storageKey);
  if (path.dirname(target) !== root || !target.startsWith(`${root}${path.sep}`)) {
    throw new AppError(403, 'Storage path access denied.', 'STORAGE_PATH_FORBIDDEN');
  }
  return target;
}

class LocalPrivateStorageProvider implements PrivateStorageProvider {
  async saveFile(buffer: Buffer): Promise<{ storageKey: string }> {
    const root = getStorageRoot();
    await fs.mkdir(root, { recursive: true, mode: 0o700 });
    const storageKey = `rec_${crypto.randomUUID()}.bin`;
    const filePath = resolveSafeStoragePath(storageKey);
    await fs.writeFile(filePath, buffer, { mode: 0o600, flag: 'wx' });
    return { storageKey };
  }

  async readFile(storageKey: string): Promise<Buffer> {
    const filePath = resolveSafeStoragePath(storageKey);
    try {
      return await fs.readFile(filePath);
    } catch (err) {
      if ((err as NodeJS.ErrnoException)?.code === 'ENOENT') {
        throw new AppError(
          404,
          'Document content could not be found in private storage.',
          'RECORD_FILE_MISSING'
        );
      }
      throw err;
    }
  }

  async deleteFile(storageKey: string): Promise<void> {
    const filePath = resolveSafeStoragePath(storageKey);
    try {
      await fs.unlink(filePath);
    } catch (err) {
      if ((err as NodeJS.ErrnoException)?.code !== 'ENOENT') {
        throw err;
      }
    }
  }
}

export const privateStorage: PrivateStorageProvider = new LocalPrivateStorageProvider();

export async function clearTestPrivateStorage(): Promise<void> {
  if (env.NODE_ENV !== 'test') return;
  const root = getStorageRoot();
  await fs.rm(root, { recursive: true, force: true });
}
