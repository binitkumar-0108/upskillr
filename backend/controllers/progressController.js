const mongoose = require('mongoose');
const Course = require('../models/Course');
const Video = require('../models/Video');
const Enrollment = require('../models/Enrollment');
const LessonProgress = require('../models/LessonProgress');

const getMyProgress = async (req, res) => {
  try {
    const rows = await LessonProgress.find({ learner: req.user._id }).select('course video completedAt').lean();
    return res.json(rows.map((row) => ({ courseId: String(row.course), videoId: String(row.video), completedAt: row.completedAt })));
  } catch (error) { return res.status(500).json({ message: error.message || 'Server error' }); }
};

const completeLesson = async (req, res) => {
  try {
    const { courseId, videoId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(courseId) || !mongoose.Types.ObjectId.isValid(videoId)) return res.status(404).json({ message: 'Course or video not found' });
    const [course, video, enrolled] = await Promise.all([
      Course.findById(courseId).select('_id'),
      Video.findOne({ _id: videoId, course: courseId }).select('_id'),
      Enrollment.exists({ learner: req.user._id, course: courseId }),
    ]);
    if (!course || !video) return res.status(404).json({ message: 'Course or video not found' });
    if (!enrolled) return res.status(403).json({ message: 'Enroll in this course to record lesson progress' });
    const progress = await LessonProgress.findOneAndUpdate(
      { learner: req.user._id, course: courseId, video: videoId },
      { $setOnInsert: { learner: req.user._id, course: courseId, video: videoId, completedAt: new Date() } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    return res.json({ courseId: String(progress.course), videoId: String(progress.video), completedAt: progress.completedAt });
  } catch (error) { return res.status(500).json({ message: error.message || 'Server error' }); }
};

module.exports = { getMyProgress, completeLesson };
