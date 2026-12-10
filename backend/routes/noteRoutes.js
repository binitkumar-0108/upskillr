const express = require('express');
const router = express.Router();
const { updateNote, deleteNote } = require('../controllers/noteController');
const { allowRoles } = require('../middleware/auth');

// Mounted at /api/notes.
router.put('/:id', allowRoles('instructor', 'admin', 'superAdmin'), updateNote);
router.delete('/:id', allowRoles('instructor', 'admin', 'superAdmin'), deleteNote);

module.exports = router;
