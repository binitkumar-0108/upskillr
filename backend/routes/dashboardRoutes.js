const router = require('express').Router();
const { getPlatformSummary } = require('../controllers/dashboardController');
const { allowRoles } = require('../middleware/auth');
router.get('/summary', allowRoles('admin', 'superAdmin'), getPlatformSummary);
module.exports = router;
