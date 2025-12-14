import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { isS3Enabled } from '../services/s3Service.js';

// Ensure base uploads directory exists
const baseDir = path.resolve(process.cwd(), 'uploads');
if (!fs.existsSync(baseDir)) {
  fs.mkdirSync(baseDir, { recursive: true });
}

const useS3 = isS3Enabled();

function makeStorage(subdir = 'chat') {
  if (useS3) {
    return multer.memoryStorage();
  }
  return multer.diskStorage({
    destination: function (_req, _file, cb) {
      const now = new Date();
      const dir = path.join(
        baseDir,
        subdir,
        String(now.getUTCFullYear()),
        String(now.getUTCMonth() + 1).padStart(2, '0')
      );
      fs.mkdirSync(dir, { recursive: true });
      cb(null, dir);
    },
    filename: function (_req, file, cb) {
      const ts = Date.now();
      const safe = (file.originalname || 'upload').replace(/[^a-zA-Z0-9_.-]/g, '_');
      cb(null, `${ts}-${safe}`);
    },
  });
}

function buildFileFilter(allowedMime = [/^image\//]) {
  return (_req, file, cb) => {
    const accepted = allowedMime.some((rule) => {
      if (typeof rule === 'string') return file.mimetype === rule;
      if (rule instanceof RegExp) return rule.test(file.mimetype);
      if (typeof rule === 'function') return rule(file);
      return false;
    });
    if (accepted) return cb(null, true);
    return cb(new Error('Tipo de archivo no permitido'));
  };
}

export function makeUpload(options = {}) {
  if (typeof options === 'string') {
    options = { subdir: options };
  }
  const {
    subdir = 'chat',
    allowedMime = [/^image\//],
    maxFileSizeMB = 5,
  } = options || {};
  return multer({
    storage: makeStorage(subdir),
    fileFilter: buildFileFilter(allowedMime),
    limits: { fileSize: maxFileSizeMB * 1024 * 1024 },
  });
}

export const uploadImage = makeUpload();
export const uploadDeliveryEvidence = makeUpload({
  subdir: 'deliveries',
  allowedMime: [
    /^image\//,
    /^video\/mp4$/i,
    /^video\/quicktime$/i,
    /^video\/webm$/i,
  ],
  maxFileSizeMB: 50,
});

export default uploadImage;
