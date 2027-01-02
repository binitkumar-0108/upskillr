const bcrypt = require('bcryptjs');
const User = require('../models/User');

const listAdmins = async (_req, res) => {
  try {
    const admins = await User.find({ role: 'admin' }).select('name email createdAt').sort({ createdAt: -1 }).lean();
    res.json(admins);
  } catch (error) { res.status(500).json({ message: error.message || 'Server error' }); }
};

const createAdmin = async (req, res) => {
  try {
    const { name, email, password } = req.body;
    if (!name?.trim() || !email?.trim() || !password || password.length < 8) return res.status(400).json({ message: 'Name, email, and a password of at least 8 characters are required' });
    const normalizedEmail = email.trim().toLowerCase();
    if (await User.exists({ email: normalizedEmail })) return res.status(409).json({ message: 'Email already registered' });
    const admin = await User.create({ name: name.trim(), email: normalizedEmail, password: await bcrypt.hash(password, 12), role: 'admin' });
    res.status(201).json({ _id: admin._id, name: admin.name, email: admin.email, role: admin.role, isActive: admin.isActive !== false, createdAt: admin.createdAt });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: 'Email already registered' });
    res.status(500).json({ message: error.message || 'Server error' });
  }
};

const removeAdmin = async (req, res) => {
  try {
    const admin = await User.findOneAndDelete({ _id: req.params.id, role: 'admin' });
    if (!admin) return res.status(404).json({ message: 'Admin not found' });
    res.json({ message: 'Admin removed' });
  } catch (error) { res.status(500).json({ message: error.message || 'Server error' }); }
};

module.exports = { listAdmins, createAdmin, removeAdmin };
