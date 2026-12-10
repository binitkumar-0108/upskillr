const mongoose = require('mongoose');
const Course = require('../models/Course');
const Video = require('../models/Video');
const Enrollment = require('../models/Enrollment');
const LessonProgress = require('../models/LessonProgress');
const AssessmentAttempt = require('../models/AssessmentAttempt');
const { getLectureAccess } = require('../utils/lectureAccess');

const getMyProgress = async (req, res) => {
  try {
    const rows = await LessonProgress.find({ learner: req.user._id }).select('course video completedAt').lean();
    return res.json(rows.map((row) => ({ courseId: String(row.course), videoId: String(row.video), completedAt: row.completedAt })));
  } catch (error) { return res.status(500).json({ message: error.message || 'Server error' }); }
};

/**
 * Returns the learner's best assessment result per lecture. A lecture's assessment
 * activity counts as complete once the best attempt reaches the assessment's passing score.
 */
const getMyAssessmentProgress = async (req, res) => {
  try {
    const rows = await AssessmentAttempt.find({ learner: req.user._id })
      .populate('assessment', 'passingScore')
      .select('course video assessment percentage passed submittedAt')
      .sort({ submittedAt: -1 })
      .lean();
    const best = new Map();
    for (const row of rows) {
      if (!row.assessment) continue;
      const key = String(row.assessment._id);
      const current = best.get(key);
      if (!current || row.percentage > current.percentage) best.set(key, row);
    }
    return res.json([...best.values()].map((row) => ({
      courseId: String(row.course),
      videoId: row.video ? String(row.video) : null,
      assessmentId: String(row.assessment._id),
      bestPercentage: row.percentage,
      passed: row.percentage >= (row.assessment.passingScore ?? 60),
      completedAt: row.submittedAt,
    })));
  } catch (error) { return res.status(500).json({ message: error.message || 'Server error' }); }
};

const completeLesson = async (req, res) => {
  try {
    const { courseId, videoId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(courseId) || !mongoose.Types.ObjectId.isValid(videoId)) return res.status(404).json({ message: 'Course or video not found' });
    const [course, video, enrolled] = await Promise.all([
      Course.findById(courseId).select('_id'),
      Video.findOne({ _id: videoId, course: courseId }).select('_id course'),
      Enrollment.exists({ learner: req.user._id, course: courseId }),
    ]);
    if (!course || !video) return res.status(404).json({ message: 'Course or video not found' });
    if (!enrolled) return res.status(403).json({ message: 'Enroll in this course to record lesson progress' });
    const access = await getLectureAccess(video, req.user._id);
    if (!access.videoUnlocked) return res.status(403).json({ message: 'Finish the previous lecture before marking this one complete' });
    const progress = await LessonProgress.findOneAndUpdate(
      { learner: req.user._id, course: courseId, video: videoId },
      { $setOnInsert: { learner: req.user._id, course: courseId, video: videoId, completedAt: new Date() } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    return res.json({ courseId: String(progress.course), videoId: String(progress.video), completedAt: progress.completedAt });
  } catch (error) { return res.status(500).json({ message: error.message || 'Server error' }); }
};

module.exports = { getMyProgress, getMyAssessmentProgress, completeLesson };
