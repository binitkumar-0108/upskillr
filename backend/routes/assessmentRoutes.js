const express = require('express');
const router = express.Router();
const {
  getAssessment,
  submitAttempt,
  getMyAttempts,
  getManagedAssessment,
  updateAssessment,
  deleteAssessment,
} = require('../controllers/assessmentController');
const { allowRoles } = require('../middleware/auth');

// Mounted at /api/assessments.
router.get('/:id/attempts', allowRoles('learner'), getMyAttempts);
router.post('/:id/attempts', allowRoles('learner'), submitAttempt);
router.get('/:id/manage', allowRoles('instructor', 'admin', 'superAdmin'), getManagedAssessment);
router.put('/:id', allowRoles('instructor', 'admin', 'superAdmin'), updateAssessment);
router.delete('/:id', allowRoles('instructor', 'admin', 'superAdmin'), deleteAssessment);
router.get('/:id', allowRoles('learner'), getAssessment);

module.exports = router;
