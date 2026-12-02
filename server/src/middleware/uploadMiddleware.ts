import type { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { MAX_RECORD_FILE_SIZE_BYTES } from '../utils/fileValidation.js';
import { AppError } from '../utils/httpError.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_RECORD_FILE_SIZE_BYTES,
    files: 1,
    fields: 12,
  },
});

export function handleSingleMedicalUpload(req: Request, res: Response, next: NextFunction) {
  upload.single('file')(req, res, (err: unknown) => {
    if (!err) {
      return next();
    }

    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return next(
          new AppError(
            413,
            'File exceeds the maximum allowed size of 10 MB.',
            'FILE_TOO_LARGE'
          )
        );
      }
      if (err.code === 'LIMIT_UNEXPECTED_FILE') {
        return next(
          new AppError(
            400,
            'Unexpected upload field. Submit the document under the "file" field.',
            'UNEXPECTED_UPLOAD_FIELD'
          )
        );
      }
      return next(new AppError(400, err.message, 'UPLOAD_VALIDATION_ERROR'));
    }

    return next(err);
  });
}
