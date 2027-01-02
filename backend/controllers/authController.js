const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const User = require('../models/User');
const SetupState = require('../models/SetupState');

const issueSession = (user) => ({
  user: { _id: user._id, name: user.name, email: user.email, role: user.role, verificationStatus: user.verificationStatus, profileImage: '' },
  token: jwt.sign({ id: user._id }, process.env.JWT_SECRET || 'upskillr-development-secret', { expiresIn: '7d' }),
});

const register = async (req, res) => {
  try {
    const { name, email, password, role = 'learner' } = req.body;
    if (!name?.trim() || !email?.trim() || !password || password.length < 6) return res.status(400).json({ message: 'Name, email, and a password of at least 6 characters are required' });
    if (!['learner', 'instructor'].includes(role)) return res.status(400).json({ message: 'Invalid account role' });
    const normalizedEmail = email.trim().toLowerCase();
    if (await User.exists({ email: normalizedEmail })) return res.status(409).json({ message: 'Email already registered' });
    const user = await User.create({ name: name.trim(), email: normalizedEmail, password: await bcrypt.hash(password, 12), role });
    return res.status(201).json(issueSession(user));
  } catch (error) { return res.status(500).json({ message: error.message || 'Server error' }); }
};

const login = async (req, res) => {
  try {
    const user = await User.findOne({ email: req.body.email?.trim().toLowerCase() });
    if (!user) {
      return res.status(401).json({ code: 'EMAIL_NOT_REGISTERED', message: 'No account found for this email.' });
    }
    if (!user.isActive || !(await bcrypt.compare(req.body.password || '', user.password))) return res.status(401).json({ message: 'Invalid email or password' });
    return res.json(issueSession(user));
  } catch (error) { return res.status(500).json({ message: error.message || 'Server error' }); }
};

const bootstrapSuperAdmin = async (req, res) => {
  const configuredKey = process.env.SUPERADMIN_SETUP_KEY;
  if (!configuredKey) return res.status(503).json({ message: 'Initial setup is disabled. Configure SUPERADMIN_SETUP_KEY on the server first.' });
  const providedKey = Buffer.from(String(req.body.setupKey || ''));
  const expectedKey = Buffer.from(configuredKey);
  if (providedKey.length !== expectedKey.length || !crypto.timingSafeEqual(providedKey, expectedKey)) return res.status(403).json({ message: 'Invalid setup key' });

  const { name, email, password } = req.body;
  if (!name?.trim() || !email?.trim() || !password || password.length < 8) return res.status(400).json({ message: 'Name, email, and a password of at least 8 characters are required' });
  try {
    if (await User.exists({ role: 'superAdmin' })) return res.status(409).json({ message: 'A Super Admin already exists' });
    const normalizedEmail = email.trim().toLowerCase();
    if (await User.exists({ email: normalizedEmail })) return res.status(409).json({ message: 'Email already registered' });
    await SetupState.init();
    await SetupState.create({ key: 'initial-super-admin' });
    const user = await User.create({ name: name.trim(), email: normalizedEmail, password: await bcrypt.hash(password, 12), role: 'superAdmin' });
    return res.status(201).json(issueSession(user));
  } catch (error) {
    const superAdminExists = await User.exists({ role: 'superAdmin' }).catch(() => true);
    if (!superAdminExists) await SetupState.deleteOne({ key: 'initial-super-admin' }).catch(() => {});
    if (error.code === 11000) return res.status(409).json({ message: superAdminExists ? 'Initial Super Admin setup has already been used' : 'Email already registered' });
    return res.status(500).json({ message: error.message || 'Server error' });
  }
};

const updateProfile = async (req, res) => {
  try {
    const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
    if (!name) return res.status(400).json({ message: 'Name is required' });
    if (name.length > 100) return res.status(400).json({ message: 'Name must be 100 characters or fewer' });
    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ message: 'Account not found' });
    user.name = name;
    await user.save();
    return res.json({ user: { _id: user._id, name: user.name, email: user.email, role: user.role, verificationStatus: user.verificationStatus, profileImage: '' } });
  } catch (error) { return res.status(500).json({ message: error.message || 'Server error' }); }
};

const changePassword = async (req, res) => {
  try {
    const currentPassword = typeof req.body.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = typeof req.body.newPassword === 'string' ? req.body.newPassword : '';
    const minLength = ['admin', 'superAdmin'].includes(req.user.role) ? 8 : 6;
    if (!currentPassword || !newPassword) return res.status(400).json({ message: 'Current password and new password are required' });
    if (newPassword.length < minLength) return res.status(400).json({ message: `New password must be at least ${minLength} characters` });
    if (currentPassword === newPassword) return res.status(400).json({ message: 'New password must be different from current password' });
    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ message: 'Account not found' });
    if (!(await bcrypt.compare(currentPassword, user.password))) return res.status(400).json({ message: 'Current password is incorrect' });
    user.password = await bcrypt.hash(newPassword, 12);
    await user.save();
    return res.json({ message: 'Password updated' });
  } catch (error) { return res.status(500).json({ message: error.message || 'Server error' }); }
};

module.exports = { register, login, bootstrapSuperAdmin, updateProfile, changePassword };
