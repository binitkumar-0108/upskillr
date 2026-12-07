const router = require('express').Router();
const { getCourseRatings, submitCourseRating } = require('../controllers/ratingController');
const { allowRoles } = require('../middleware/auth');
router.get('/course/:courseId', getCourseRatings);
router.post('/course/:courseId', allowRoles('learner'), submitCourseRating);
module.exports = router;
