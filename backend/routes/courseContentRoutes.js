const express = require('express');
const router = express.Router({ mergeParams: true });
const { listCourseAssessments, createCourseAssessment } = require('../controllers/assessmentController');
const { listCourseNotes, addNote } = require('../controllers/noteController');
const { allowRoles } = require('../middleware/auth');

// Mounted at /api/courses.

// Assessments belong to a course; a lecturer link is optional.
router.get('/:courseId/assessments', listCourseAssessments);
router.post('/:courseId/assessments', allowRoles('instructor'), createCourseAssessment);

// Notes are a separate content type, like videos.
router.get('/:courseId/notes', listCourseNotes);
router.post('/:courseId/notes', allowRoles('instructor'), addNote);

module.exports = router;
