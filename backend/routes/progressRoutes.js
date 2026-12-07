const router = require('express').Router();
const { getMyProgress, completeLesson } = require('../controllers/progressController');
const { allowRoles } = require('../middleware/auth');
router.use(allowRoles('learner'));
router.get('/mine', getMyProgress);
router.post('/:courseId/:videoId/complete', completeLesson);
module.exports = router;
