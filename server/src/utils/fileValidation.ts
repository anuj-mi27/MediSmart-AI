import crypto from 'node:crypto';
import path from 'node:path';
import { AppError } from './httpError.js';

export const MAX_RECORD_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export type SupportedRecordMimeType = 'application/pdf' | 'image/jpeg' | 'image/png';

export interface ValidatedFileMetadata {
  mimeType: SupportedRecordMimeType;
  fileTypeLabel: 'PDF' | 'JPEG' | 'PNG';
  canonicalExtension: 'pdf' | 'jpg' | 'png';
  sanitizedFilename: string;
  fileSize: number;
  sha256Hash: string;
}

const ALLOWED_EXTENSIONS: Record<string, SupportedRecordMimeType> = {
  '.pdf': 'application/pdf',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
};

const ALLOWED_CLIENT_MIMES = new Set<string>([
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/pjpeg',
  'image/png',
]);

/**
 * Inspects file magic bytes instead of trusting extension or client Content-Type.
 * Blocks disguised HTML, SVG, JS, executables, or corrupted/empty files.
 */
export function detectMagicByteSignature(buffer: Buffer): {
  mimeType: SupportedRecordMimeType;
  fileTypeLabel: 'PDF' | 'JPEG' | 'PNG';
  canonicalExtension: 'pdf' | 'jpg' | 'png';
} | null {
  if (buffer.length < 8) {
    return null;
  }

  // PDF: "%PDF-" (25 50 44 46 2D)
  if (
    buffer[0] === 0x25 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x44 &&
    buffer[3] === 0x46 &&
    buffer[4] === 0x2d
  ) {
    return {
      mimeType: 'application/pdf',
      fileTypeLabel: 'PDF',
      canonicalExtension: 'pdf',
    };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return {
      mimeType: 'image/png',
      fileTypeLabel: 'PNG',
      canonicalExtension: 'png',
    };
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return {
      mimeType: 'image/jpeg',
      fileTypeLabel: 'JPEG',
      canonicalExtension: 'jpg',
    };
  }

  return null;
}

export function sanitizeOriginalFilename(rawName: string): string {
  const base = path.basename(rawName || 'document');
  const cleaned = base
    .replace(/\0/g, '')
    .replace(/[^a-zA-Z0-9._\-\s]/g, '_')
    .replace(/\s+/g, ' ')
    .trim();
  return (cleaned || 'medical_document').slice(0, 120);
}

export function validateUploadedMedicalFile(file: {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}): ValidatedFileMetadata {
  if (!file || !Buffer.isBuffer(file.buffer) || file.buffer.length === 0) {
    throw new AppError(400, 'Uploaded file is empty.', 'EMPTY_UPLOAD_FILE');
  }

  if (file.buffer.length > MAX_RECORD_FILE_SIZE_BYTES || file.size > MAX_RECORD_FILE_SIZE_BYTES) {
    throw new AppError(
      413,
      'File exceeds the maximum allowed size of 10 MB.',
      'FILE_TOO_LARGE'
    );
  }

  const sanitizedFilename = sanitizeOriginalFilename(file.originalname);
  const ext = path.extname(sanitizedFilename).toLowerCase();
  const expectedFromExt = ALLOWED_EXTENSIONS[ext];
  if (!expectedFromExt) {
    throw new AppError(
      400,
      'Unsupported file extension. Only PDF, JPG, JPEG, and PNG documents are allowed.',
      'UNSUPPORTED_FILE_TYPE'
    );
  }

  if (file.mimetype && !ALLOWED_CLIENT_MIMES.has(file.mimetype.toLowerCase())) {
    throw new AppError(
      400,
      'Unsupported file MIME type. Only PDF, JPG, JPEG, and PNG documents are allowed.',
      'UNSUPPORTED_FILE_TYPE'
    );
  }

  const detected = detectMagicByteSignature(file.buffer);
  if (!detected) {
    throw new AppError(
      400,
      'File content failed security signature validation. Only genuine PDF, JPEG, or PNG files are accepted.',
      'INVALID_FILE_CONTENT'
    );
  }

  if (detected.mimeType !== expectedFromExt) {
    throw new AppError(
      400,
      'File extension does not match actual file content.',
      'FILE_TYPE_MISMATCH'
    );
  }

  const sha256Hash = crypto.createHash('sha256').update(file.buffer).digest('hex');

  return {
    mimeType: detected.mimeType,
    fileTypeLabel: detected.fileTypeLabel,
    canonicalExtension: detected.canonicalExtension,
    sanitizedFilename,
    fileSize: file.buffer.length,
    sha256Hash,
  };
}
