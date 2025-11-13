import multer from 'multer';
import path from 'path';
import fs from 'fs';

// Ensure base uploads directory exists
const baseDir = path.resolve(process.cwd(), 'uploads');
if (!fs.existsSync(baseDir)) {
  fs.mkdirSync(baseDir, { recursive: true });
}

function makeStorage(subdir = 'chat') {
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

const fileFilter = (_req, file, cb) => {
  // Accept only images
  if (/^image\//.test(file.mimetype)) return cb(null, true);
  return cb(new Error('Solo se permiten imágenes'));
};

export const uploadImage = multer({
  storage: makeStorage('chat'),
  fileFilter,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
});

export function makeUpload(subdir = 'chat') {
  return multer({
    storage: makeStorage(subdir),
    fileFilter,
    limits: { fileSize: 5 * 1024 * 1024 },
  });
}

export default uploadImage;
