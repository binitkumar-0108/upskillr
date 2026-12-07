const mongoose = require('mongoose');
const User = require('../models/User');

const STATUSES = ['pending', 'verified', 'unverified'];
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const listInstructorVerification = async (req, res) => {
  try {
    const legacyInstructors = await User.find({ role: 'instructor', $or: [{ verificationStatus: { $exists: false } }, { verificationStatus: null }] });
    for (const instructor of legacyInstructors) {
      instructor.verificationStatus = 'pending';
      instructor.verificationHistory.push({ status: 'pending', changedBy: req.user._id, note: 'Set to pending during verification rollout' });
      await instructor.save();
    }

    const query = { role: 'instructor' };
    if (req.query.status && req.query.status !== 'all') {
      if (!STATUSES.includes(req.query.status)) return res.status(400).json({ message: 'Invalid verification status' });
      query.verificationStatus = req.query.status;
    }
    const search = String(req.query.search || '').trim();
    if (search) {
      const pattern = new RegExp(escapeRegex(search), 'i');
      query.$or = [{ name: pattern }, { email: pattern }];
    }
    const instructors = await User.find(query)
      .select('name email createdAt verificationStatus verificationHistory')
      .populate('verificationHistory.changedBy', 'name email')
      .sort({ createdAt: -1 })
      .lean();
    return res.json(instructors);
  } catch (error) { return res.status(500).json({ message: error.message || 'Server error' }); }
};

const updateInstructorVerification = async (req, res) => {
  try {
    const { instructorId } = req.params;
    const { status, note = '' } = req.body || {};
    if (!mongoose.Types.ObjectId.isValid(instructorId)) return res.status(404).json({ message: 'Instructor not found' });
    if (!STATUSES.includes(status)) return res.status(400).json({ message: 'Status must be pending, verified, or unverified' });
    if (typeof note !== 'string' || note.length > 500) return res.status(400).json({ message: 'Note must be 500 characters or less' });

    const instructor = await User.findOne({ _id: instructorId, role: 'instructor' });
    if (!instructor) return res.status(404).json({ message: 'Instructor not found' });
    if (instructor.verificationStatus !== status) {
      instructor.verificationStatus = status;
      instructor.verificationHistory.push({ status, changedBy: req.user._id, note: note.trim() });
      await instructor.save();
    }
    const saved = await User.findById(instructor._id)
      .select('name email createdAt verificationStatus verificationHistory')
      .populate('verificationHistory.changedBy', 'name email')
      .lean();
    return res.json(saved);
  } catch (error) { return res.status(500).json({ message: error.message || 'Server error' }); }
};

const getMyVerification = async (req, res) => {
  try {
    const instructor = await User.findOne({ _id: req.user._id, role: 'instructor' });
    if (!instructor) return res.status(404).json({ message: 'Instructor not found' });
    const stored = await User.collection.findOne({ _id: instructor._id }, { projection: { verificationStatus: 1 } });
    if (!stored?.verificationStatus) {
      instructor.verificationStatus = 'pending';
      instructor.verificationHistory.push({ status: 'pending', changedBy: instructor._id, note: 'Set to pending during verification rollout' });
      await instructor.save();
    }
    return res.json({ verificationStatus: instructor.verificationStatus, verificationHistory: instructor.verificationHistory });
  } catch (error) { return res.status(500).json({ message: error.message || 'Server error' }); }
};

module.exports = { listInstructorVerification, updateInstructorVerification, getMyVerification };
