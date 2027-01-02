const fs = require('node:fs');
const { pipeline } = require('node:stream/promises');
const mongoose = require('mongoose');
const { safeUnlink, removeStoredFile, resolveStoredPath } = require('../middleware/uploadDocument');

const bucket = () => new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: 'courseFiles' });

async function deleteFile({ gridFsId, fileName }) {
  if (!gridFsId) return removeStoredFile(fileName);
  try {
    await bucket().delete(gridFsId);
  } catch (error) {
    console.error('Could not clean up stored document', gridFsId, error.message);
  }
}

// Multer stages a validated upload locally. Persist the bytes before publishing
// the document reference so other API servers can immediately serve it.
async function saveUpload(doc, file) {
  const upload = bucket().openUploadStream(file.filename);
  try {
    await pipeline(fs.createReadStream(file.path), upload);
    doc.gridFsId = upload.id;
    await doc.save();
    return doc;
  } catch (error) {
    await deleteFile({ gridFsId: upload.id });
    throw error;
  } finally {
    safeUnlink(file.path);
  }
}

async function openFile(doc) {
  if (doc.gridFsId) {
    const files = bucket();
    const stored = await files.find({ _id: doc.gridFsId }).next();
    if (!stored || stored.length !== doc.size) return null;
    return files.openDownloadStream(doc.gridFsId);
  }
  const local = resolveStoredPath(doc.fileName);
  if (!local || !fs.existsSync(local) || fs.statSync(local).size !== doc.size) return null;
  return fs.createReadStream(local);
}

module.exports = { saveUpload, openFile, deleteFile };
