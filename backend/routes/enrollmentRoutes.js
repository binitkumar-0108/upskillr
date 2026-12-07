const router = require('express').Router();
const Course = require('../models/Course');
const Enrollment = require('../models/Enrollment');
const { allowRoles } = require('../middleware/auth');

router.get('/mine', allowRoles('learner'), async (req, res) => {
  try {
    const rows = await Enrollment.find({ learner: req.user._id }).populate('course').sort({ enrolledAt: -1 });
    res.json(rows);
  } catch (error) { res.status(500).json({ message: error.message }); }
});

router.post('/:courseId', allowRoles('learner'), async (req, res) => {
  try {
    const course = await Course.findOne({ _id: req.params.courseId, isPublished: true });
    if (!course) return res.status(404).json({ message: 'Course not found' });
    const enrollment = await Enrollment.findOneAndUpdate({ learner: req.user._id, course: course._id }, { $setOnInsert: { learner: req.user._id, course: course._id } }, { upsert: true, new: true, setDefaultsOnInsert: true });
    res.status(200).json(enrollment);
  } catch (error) { res.status(500).json({ message: error.message }); }
});
module.exports = router;
