const router = require('express').Router();
const { allowRoles } = require('../middleware/auth');
const { listInstructorVerification, updateInstructorVerification, getMyVerification } = require('../controllers/instructorController');

router.get('/verification', allowRoles('admin', 'superAdmin'), listInstructorVerification);
router.patch('/verification/:instructorId', allowRoles('admin', 'superAdmin'), updateInstructorVerification);
router.get('/verification/mine', allowRoles('instructor'), getMyVerification);

module.exports = router;
