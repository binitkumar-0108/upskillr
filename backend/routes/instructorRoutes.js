const router = require('express').Router();
const { allowRoles } = require('../middleware/auth');
const { listInstructorVerification, updateInstructorVerification, getMyVerification, getOverview, getCourseStudents, getProgress } = require('../controllers/instructorController');

router.get('/overview', allowRoles('instructor'), getOverview);
router.get('/progress', allowRoles('instructor'), getProgress);
router.get('/courses/:courseId/students', allowRoles('instructor', 'admin', 'superAdmin'), getCourseStudents);
router.get('/verification', allowRoles('admin', 'superAdmin'), listInstructorVerification);
router.patch('/verification/:instructorId', allowRoles('admin', 'superAdmin'), updateInstructorVerification);
router.get('/verification/mine', allowRoles('instructor'), getMyVerification);

module.exports = router;
