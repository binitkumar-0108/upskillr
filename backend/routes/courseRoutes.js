const express = require('express');
const router = express.Router();
const {
  getAllCourses,
  getCourseById,
  createCourse,
  deleteCourse,
} = require('../controllers/courseController');
const { allowRoles } = require('../middleware/auth');
const Course = require('../models/Course');
const Video = require('../models/Video');
const Enrollment = require('../models/Enrollment');
const VideoView = require('../models/VideoView');

router.get('/', getAllCourses);
router.post('/', allowRoles('instructor'), createCourse);
router.get('/:id', getCourseById);
router.put('/:id', allowRoles('instructor'), async (req, res) => {
  try {
    const course = await Course.findOne({ _id: req.params.id, instructor: req.user._id });
    if (!course) return res.status(404).json({ message: 'Course not found' });
    if (Array.isArray(req.body.modules)) {
      if (req.body.modules.some((m) => !m.title?.trim())) return res.status(400).json({ message: 'Every module needs a name' });
      course.modules = req.body.modules.map((m, index) => ({ ...(m._id ? { _id: m._id } : {}), title: m.title.trim(), order: index }));
      const validModuleIds = new Set(course.modules.map((m) => String(m._id)));
      await Video.updateMany({ course: course._id, module: { $nin: [...validModuleIds] } }, { $unset: { module: 1 } });
    }
    await course.save();
    res.json(course);
  } catch (error) { res.status(500).json({ message: error.message || 'Server error' }); }
});
router.delete('/:id', allowRoles('instructor', 'admin', 'superAdmin'), deleteCourse);

module.exports = router;
