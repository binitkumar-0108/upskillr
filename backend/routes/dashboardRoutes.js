const router = require('express').Router();
const { getPlatformSummary, getEnrollments } = require('../controllers/dashboardController');
const { allowRoles } = require('../middleware/auth');
router.get('/summary', allowRoles('admin', 'superAdmin'), getPlatformSummary);
router.get('/enrollments', allowRoles('admin', 'superAdmin'), getEnrollments);
module.exports = router;
