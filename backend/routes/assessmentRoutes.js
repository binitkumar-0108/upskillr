const express = require('express');
const router = express.Router();
const {
  getAssessment,
  submitAttempt,
  getMyAttempts,
  getManagedAssessment,
  upsertAssessment,
  deleteAssessment,
} = require('../controllers/assessmentController');
const { allowRoles } = require('../middleware/auth');

// Mounted at /api/videos, alongside videoRoutes.
router.get('/:id/assessment', allowRoles('learner'), getAssessment);
router.get('/:id/assessment/attempts', allowRoles('learner'), getMyAttempts);
router.post('/:id/assessment/attempts', allowRoles('learner'), submitAttempt);

// Instructor authoring: questions, options and the correct answer are stored in MongoDB.
router.get('/:id/assessment/manage', allowRoles('instructor', 'admin', 'superAdmin'), getManagedAssessment);
router.put('/:id/assessment', allowRoles('instructor', 'admin', 'superAdmin'), upsertAssessment);
router.delete('/:id/assessment', allowRoles('instructor', 'admin', 'superAdmin'), deleteAssessment);

module.exports = router;
