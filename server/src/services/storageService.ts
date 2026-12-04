import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { env } from '../config/env.js';
import { getSupabaseAdminClient } from '../config/supabase.js';
import { AppError } from '../utils/httpError.js';

/**
 * Private Storage Architecture (Phase 7 + Phase 9)
 * ---------------------------------------------------------------------------
 * - When `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are configured (production),
 *   medical files are stored in a private Supabase Storage bucket using random UUID
 *   object keys (`rep_<uuid>.bin` / `rec_<uuid>.bin`). Public URLs are never exposed.
 * - In local development and automated tests, files are stored in a private directory
 *   outside Vite/Express public folders.
 */
export interface PrivateStorageProvider {
  saveFile(
    buffer: Buffer,
    options?: { prefix?: 'rec' | 'rep'; contentType?: string }
  ): Promise<{ storageKey: string; provider: 'supabase' | 'local' }>;
  readFile(storageKey: string, providerHint?: string): Promise<Buffer>;
  deleteFile(storageKey: string, providerHint?: string): Promise<void>;
}

const STORAGE_KEY_REGEX = /^(rec|rep)_[a-f0-9-]{36}\.bin$/;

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
  async saveFile(
    buffer: Buffer,
    options?: { prefix?: 'rec' | 'rep'; contentType?: string }
  ): Promise<{ storageKey: string; provider: 'supabase' | 'local' }> {
    const root = getStorageRoot();
    await fs.mkdir(root, { recursive: true, mode: 0o700 });
    const prefix = options?.prefix ?? 'rec';
    const storageKey = `${prefix}_${crypto.randomUUID()}.bin`;
    const filePath = resolveSafeStoragePath(storageKey);
    await fs.writeFile(filePath, buffer, { mode: 0o600, flag: 'wx' });
    return { storageKey, provider: 'local' };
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

class SupabasePrivateStorageProvider implements PrivateStorageProvider {
  private readonly localFallback = new LocalPrivateStorageProvider();

  private getBucketName(): string {
    return env.SUPABASE_STORAGE_BUCKET.trim() || 'medical-reports';
  }

  private logStorageError(operation: 'upload' | 'download' | 'delete' | 'createBucket', bucket: string, error: unknown) {
    if (env.NODE_ENV === 'test') return;
    const errObj = (error ?? {}) as { statusCode?: string | number; status?: number; name?: string; message?: string };
    console.error('[supabase-storage-error]', {
      operation,
      bucket,
      statusCode: errObj.statusCode ?? errObj.status ?? null,
      name: errObj.name ?? 'StorageError',
      message: String(errObj.message ?? 'Unknown storage error').slice(0, 240),
    });
  }

  async saveFile(
    buffer: Buffer,
    options?: { prefix?: 'rec' | 'rep'; contentType?: string }
  ): Promise<{ storageKey: string; provider: 'supabase' | 'local' }> {
    const admin = env.NODE_ENV === 'test' ? null : getSupabaseAdminClient();
    if (!admin) {
      return this.localFallback.saveFile(buffer, options);
    }

    const prefix = options?.prefix ?? 'rep';
    const storageKey = `${prefix}_${crypto.randomUUID()}.bin`;
    if (!STORAGE_KEY_REGEX.test(storageKey)) {
      throw new AppError(400, 'Invalid private storage key.', 'INVALID_STORAGE_KEY');
    }

    const bucket = this.getBucketName();
    const uploadOptions = {
      contentType: options?.contentType || 'application/octet-stream',
      upsert: false,
    };

    let { error } = await admin.storage.from(bucket).upload(storageKey, buffer, uploadOptions);

    if (error && /bucket.*not found|not[_\s]?found/i.test(error.message ?? '')) {
      const { error: bucketErr } = await admin.storage.createBucket(bucket, {
        public: false,
        fileSizeLimit: 10 * 1024 * 1024,
        allowedMimeTypes: ['application/pdf', 'image/jpeg', 'image/png'],
      });
      if (bucketErr && !/already exists/i.test(bucketErr.message ?? '')) {
        this.logStorageError('createBucket', bucket, bucketErr);
      } else {
        const retry = await admin.storage.from(bucket).upload(storageKey, buffer, uploadOptions);
        error = retry.error;
      }
    }

    if (error) {
      this.logStorageError('upload', bucket, error);
      throw new AppError(
        503,
        'Unable to store medical report securely in private storage.',
        'STORAGE_UPLOAD_FAILED'
      );
    }

    return { storageKey, provider: 'supabase' };
  }

  async readFile(storageKey: string, providerHint?: string): Promise<Buffer> {
    if (!STORAGE_KEY_REGEX.test(storageKey)) {
      throw new AppError(400, 'Invalid private storage key.', 'INVALID_STORAGE_KEY');
    }

    const admin = env.NODE_ENV === 'test' ? null : getSupabaseAdminClient();
    if (!admin || providerHint === 'local') {
      return this.localFallback.readFile(storageKey);
    }

    const bucket = this.getBucketName();
    const { data, error } = await admin.storage.from(bucket).download(storageKey);
    if (error || !data) {
      if (error) this.logStorageError('download', bucket, error);
      throw new AppError(
        404,
        'Document content could not be found in private storage.',
        'RECORD_FILE_MISSING'
      );
    }

    const arrayBuffer = await data.arrayBuffer();
    return Buffer.from(arrayBuffer);
  }

  async deleteFile(storageKey: string, providerHint?: string): Promise<void> {
    if (!STORAGE_KEY_REGEX.test(storageKey)) {
      throw new AppError(400, 'Invalid private storage key.', 'INVALID_STORAGE_KEY');
    }

    const admin = env.NODE_ENV === 'test' ? null : getSupabaseAdminClient();
    if (!admin || providerHint === 'local') {
      return this.localFallback.deleteFile(storageKey);
    }

    const bucket = this.getBucketName();
    const { error } = await admin.storage.from(bucket).remove([storageKey]).catch((err) => ({ error: err }));
    if (error) {
      this.logStorageError('delete', bucket, error);
    }
  }
}

export const privateStorage: PrivateStorageProvider = new SupabasePrivateStorageProvider();

export async function clearTestPrivateStorage(): Promise<void> {
  if (env.NODE_ENV !== 'test') return;
  const root = getStorageRoot();
  await fs.rm(root, { recursive: true, force: true });
}
