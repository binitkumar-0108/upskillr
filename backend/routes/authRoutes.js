const router = require('express').Router();
const { register, login, bootstrapSuperAdmin } = require('../controllers/authController');
router.post('/register', register);
router.post('/login', login);
router.post('/bootstrap-superadmin', bootstrapSuperAdmin);
module.exports = router;
