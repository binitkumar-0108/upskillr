const express = require('express');
const router = express.Router();
const { updateNote, deleteNote } = require('../controllers/noteController');
const { allowRoles } = require('../middleware/auth');
const { handleUpload } = require('../middleware/uploadDocument');

// Mounted at /api/notes.
router.put('/:id', allowRoles('instructor', 'admin', 'superAdmin'), handleUpload, updateNote);
router.delete('/:id', allowRoles('instructor', 'admin', 'superAdmin'), deleteNote);

module.exports = router;
