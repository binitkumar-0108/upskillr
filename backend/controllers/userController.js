const mongoose = require('mongoose');
const User = require('../models/User');

const listUsers = async (_req, res) => {
  try {
    const users = await User.find({ role: { $ne: 'superAdmin' } }).select('name email role isActive createdAt').sort({ createdAt: -1 }).lean();
    return res.json(users.map((user) => ({ ...user, isActive: user.isActive !== false })));
  } catch (error) { return res.status(500).json({ message: error.message || 'Server error' }); }
};

const updateUser = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(404).json({ message: 'User not found' });
    const user = await User.findOne({ _id: req.params.id, role: { $ne: 'superAdmin' } });
    if (!user) return res.status(404).json({ message: 'User not found' });
    if (String(user._id) === String(req.user._id) && (req.body.isActive === false || (req.body.role !== undefined && req.body.role !== 'admin'))) return res.status(400).json({ message: 'You cannot deactivate or demote your own account' });
    if (req.body.role !== undefined) {
      if (!['learner', 'instructor', 'admin'].includes(req.body.role)) return res.status(400).json({ message: 'Invalid role' });
      if (req.body.role === 'instructor' && user.role !== 'instructor') {
        user.verificationStatus = 'pending';
        user.verificationHistory.push({ status: 'pending', changedBy: req.user._id, note: 'Account role changed to instructor' });
      }
      user.role = req.body.role;
    }
    if (req.body.isActive !== undefined) {
      if (typeof req.body.isActive !== 'boolean') return res.status(400).json({ message: 'isActive must be true or false' });
      user.isActive = req.body.isActive;
    }
    await user.save();
    return res.json({ _id: user._id, name: user.name, email: user.email, role: user.role, verificationStatus: user.verificationStatus, isActive: user.isActive, createdAt: user.createdAt });
  } catch (error) { return res.status(500).json({ message: error.message || 'Server error' }); }
};

module.exports = { listUsers, updateUser };
