const router = require('express').Router();
const Course = require('../models/Course');
const Enrollment = require('../models/Enrollment');
const User = require('../models/User');
const { allowRoles } = require('../middleware/auth');

router.get('/mine', allowRoles('learner'), async (req, res) => {
  try {
    const rows = await Enrollment.find({ learner: req.user._id })
      .populate({ path: 'course', populate: { path: 'instructor', select: 'name' } })
      .sort({ enrolledAt: -1 });
    res.json(rows);
  } catch (error) { res.status(500).json({ message: error.message }); }
});

router.post('/:courseId', allowRoles('learner'), async (req, res) => {
  try {
    const course = await Course.findById(req.params.courseId);
    if (!course) return res.status(404).json({ message: 'Course not found' });
    const existing = await Enrollment.findOne({ learner: req.user._id, course: course._id });
    if (existing) return res.status(200).json(existing);
    if (!course.isPublished) return res.status(404).json({ message: 'Course not found' });
    if (!await User.exists({ _id: course.instructor, role: 'instructor', verificationStatus: 'verified', isActive: { $ne: false } })) return res.status(403).json({ message: 'This instructor is not currently verified. New enrollments are unavailable.' });
    const enrollment = await Enrollment.findOneAndUpdate({ learner: req.user._id, course: course._id }, { $setOnInsert: { learner: req.user._id, course: course._id } }, { upsert: true, new: true, setDefaultsOnInsert: true });
    res.status(200).json(enrollment);
  } catch (error) { res.status(500).json({ message: error.message }); }
});
module.exports = router;
