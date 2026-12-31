const express = require('express');
const router = express.Router({ mergeParams: true });
const { listCourseAssessments, createCourseAssessment } = require('../controllers/assessmentController');
const { listCourseNotes, addNote } = require('../controllers/noteController');
const { listCourseDocuments, uploadCourseDocument } = require('../controllers/documentController');
const { allowRoles } = require('../middleware/auth');
const { handleUpload } = require('../middleware/uploadDocument');

// Mounted at /api/courses.

// Assessments belong to a course; a lecturer link is optional.
router.get('/:courseId/assessments', listCourseAssessments);
router.post('/:courseId/assessments', allowRoles('instructor'), createCourseAssessment);

// Notes are a separate content type, like videos.
router.get('/:courseId/notes', listCourseNotes);
router.post('/:courseId/notes', allowRoles('instructor'), handleUpload, addNote);

// Documents (PDF & DOCX) attached to a course.
router.get('/:courseId/documents', listCourseDocuments);
router.post('/:courseId/documents', allowRoles('instructor', 'admin', 'superAdmin'), handleUpload, uploadCourseDocument);

module.exports = router;
