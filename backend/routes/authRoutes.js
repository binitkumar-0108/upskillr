const router = require('express').Router();
const { requireAuth } = require('../middleware/auth');
const { register, login, bootstrapSuperAdmin, updateProfile, changePassword } = require('../controllers/authController');
router.post('/register', register);
router.post('/login', login);
router.post('/bootstrap-superadmin', bootstrapSuperAdmin);
router.patch('/me', requireAuth, updateProfile);
router.patch('/password', requireAuth, changePassword);
module.exports = router;
