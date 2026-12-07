const router = require('express').Router();
const { listUsers, updateUser } = require('../controllers/userController');
const { allowRoles } = require('../middleware/auth');
router.use(allowRoles('admin'));
router.get('/', listUsers);
router.patch('/:id', updateUser);
module.exports = router;
