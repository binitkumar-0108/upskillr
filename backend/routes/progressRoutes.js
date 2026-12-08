const router = require('express').Router();
const { getMyProgress, getMyAssessmentProgress, completeLesson } = require('../controllers/progressController');
const { allowRoles } = require('../middleware/auth');
router.use(allowRoles('learner'));
router.get('/mine', getMyProgress);
router.get('/assessments/mine', getMyAssessmentProgress);
router.post('/:courseId/:videoId/complete', completeLesson);
module.exports = router;
