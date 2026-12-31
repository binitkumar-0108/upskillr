const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');

const UPLOAD_DIR = path.join(__dirname, '..', 'uploads', 'documents');
const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50 MB

const ALLOWED_TYPES = {
  '.pdf': {
    ext: 'pdf',
    mime: 'application/pdf',
    signature: Buffer.from([0x25, 0x50, 0x44, 0x46, 0x2d]), // %PDF-
  },
  '.docx': {
    ext: 'docx',
    mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    signature: Buffer.from([0x50, 0x4b, 0x03, 0x04]), // PK.. (ZIP container)
  },
};

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
    cb(null, UPLOAD_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const safeExt = ALLOWED_TYPES[ext] ? ext : '';
    cb(null, `${crypto.randomUUID()}${safeExt}`);
  },
});

const fileFilter = (_req, file, cb) => {
  const ext = path.extname(file.originalname || '').toLowerCase();
  const allowed = ALLOWED_TYPES[ext];
  if (!allowed) {
    const error = new Error('Only PDF (.pdf) and DOCX (.docx) files are allowed');
    error.statusCode = 400;
    return cb(error, false);
  }
  const mime = (file.mimetype || '').toLowerCase();
  // Allow exact MIME type match (also tolerate generic octet-stream only if signature check passes later)
  const validMime = mime === allowed.mime
    || (allowed.ext === 'docx' && mime === 'application/octet-stream')
    || (allowed.ext === 'pdf' && mime === 'application/octet-stream');
  if (!validMime) {
    const error = new Error(`Invalid file type for ${ext.toUpperCase()} document`);
    error.statusCode = 400;
    return cb(error, false);
  }
  return cb(null, true);
};

const uploader = multer({
  storage,
  fileFilter,
  limits: { fileSize: MAX_FILE_SIZE, files: 1 },
});

const safeUnlink = (filePath) => {
  if (!filePath) return;
  try {
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  } catch (err) {
    if (err.code !== 'ENOENT') {
      console.error('Failed to remove file:', filePath, err.message);
    }
  }
};

const removeStoredFile = (fileName) => {
  if (!fileName) return;
  const resolved = path.resolve(UPLOAD_DIR, path.basename(fileName));
  if (resolved.startsWith(path.resolve(UPLOAD_DIR) + path.sep)) {
    safeUnlink(resolved);
  }
};

const resolveStoredPath = (fileName) => {
  const resolved = path.resolve(UPLOAD_DIR, path.basename(fileName || ''));
  if (!resolved.startsWith(path.resolve(UPLOAD_DIR) + path.sep)) return null;
  return resolved;
};

const validateMagicBytes = (filePath, ext) => {
  const info = ALLOWED_TYPES[ext];
  if (!info || !filePath || !fs.existsSync(filePath)) return false;
  const fd = fs.openSync(filePath, 'r');
  try {
    const buffer = Buffer.alloc(info.signature.length);
    const bytesRead = fs.readSync(fd, buffer, 0, info.signature.length, 0);
    if (bytesRead < info.signature.length) return false;
    return buffer.equals(info.signature);
  } finally {
    fs.closeSync(fd);
  }
};

const handleUpload = (req, res, next) => {
  uploader.single('file')(req, res, (err) => {
    if (!err) {
      if (req.file) {
        const ext = path.extname(req.file.originalname || '').toLowerCase();
        if (!validateMagicBytes(req.file.path, ext)) {
          safeUnlink(req.file.path);
          return res.status(400).json({ message: 'File content does not match a valid PDF or DOCX document' });
        }
        req.fileMeta = ALLOWED_TYPES[ext];
      }
      return next();
    }
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({ message: 'File size must not exceed 50 MB.' });
      }
      return res.status(400).json({ message: err.message || 'File upload failed' });
    }
    return res.status(err.statusCode || 400).json({ message: err.message || 'Invalid file upload' });
  });
};

module.exports = {
  UPLOAD_DIR,
  MAX_FILE_SIZE,
  ALLOWED_TYPES,
  handleUpload,
  safeUnlink,
  removeStoredFile,
  resolveStoredPath,
};
