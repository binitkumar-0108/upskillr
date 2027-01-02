const router = require('express').Router();
const { listAdmins, createAdmin, removeAdmin } = require('../controllers/adminController');
const { allowRoles } = require('../middleware/auth');
router.get('/', allowRoles('admin', 'superAdmin'), listAdmins);
router.post('/', allowRoles('admin', 'superAdmin'), createAdmin);
router.delete('/:id', allowRoles('superAdmin'), removeAdmin);
module.exports = router;
