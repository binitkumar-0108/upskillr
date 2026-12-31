const express = require('express');
const router = express.Router();
const {
  listDocuments,
  uploadPlatformDocument,
  viewDocument,
  downloadDocument,
  updateDocument,
  deleteDocument,
} = require('../controllers/documentController');
const { allowRoles } = require('../middleware/auth');
const { handleUpload } = require('../middleware/uploadDocument');

// Mounted at /api/documents (all protected by requireAuth in server.js).
router.get('/', listDocuments);
router.post('/', allowRoles('admin', 'superAdmin'), handleUpload, uploadPlatformDocument);
router.get('/:id/view', viewDocument);
router.get('/:id/download', downloadDocument);
router.put('/:id', allowRoles('instructor', 'admin', 'superAdmin'), handleUpload, updateDocument);
router.delete('/:id', allowRoles('instructor', 'admin', 'superAdmin'), deleteDocument);

module.exports = router;
