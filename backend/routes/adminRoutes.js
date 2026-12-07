const router = require('express').Router();
const { listAdmins, createAdmin, removeAdmin } = require('../controllers/adminController');
const { allowRoles } = require('../middleware/auth');
router.use(allowRoles('superAdmin'));
router.get('/', listAdmins);
router.post('/', createAdmin);
router.delete('/:id', removeAdmin);
module.exports = router;
