const mongoose = require('mongoose');
const Course = require('../models/Course');
const Video = require('../models/Video');
const Enrollment = require('../models/Enrollment');
const LessonProgress = require('../models/LessonProgress');
const AssessmentAttempt = require('../models/AssessmentAttempt');
const Assessment = require('../models/Assessment');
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

/**
 * GET /api/progress/courses
 * Server-computed lesson completion and overall course progress for each
 * enrolled course of the authenticated learner (FR-07 / FR-08).
 */
const getMyCourseProgress = async (req, res) => {
  try {
    const enrollments = await Enrollment.find({ learner: req.user._id }).select('course enrolledAt').lean();
    if (!enrollments.length) return res.json([]);
    const courseIds = enrollments.map((row) => row.course);

    const [videos, assessments, lessonRows, attemptRows] = await Promise.all([
      Video.find({ course: { $in: courseIds } }).select('_id course').lean(),
      Assessment.find({ course: { $in: courseIds } }).select('_id course passingScore').lean(),
      LessonProgress.find({ learner: req.user._id, course: { $in: courseIds } }).select('course video completedAt').lean(),
      AssessmentAttempt.find({ learner: req.user._id, course: { $in: courseIds } }).select('course assessment percentage submittedAt').lean(),
    ]);

    const validVideosByCourse = new Map();
    videos.forEach((v) => {
      const k = String(v.course);
      if (!validVideosByCourse.has(k)) validVideosByCourse.set(k, new Set());
      validVideosByCourse.get(k).add(String(v._id));
    });

    const passingByAssessment = new Map();
    const assessmentsByCourse = new Map();
    assessments.forEach((a) => {
      const k = String(a.course);
      if (!assessmentsByCourse.has(k)) assessmentsByCourse.set(k, new Set());
      assessmentsByCourse.get(k).add(String(a._id));
      passingByAssessment.set(String(a._id), a.passingScore ?? 60);
    });

    const doneVideosByCourse = new Map();
    const lastActiveByCourse = new Map();
    const touch = (k, date) => {
      if (!date) return;
      const t = new Date(date).getTime();
      if (!lastActiveByCourse.has(k) || t > lastActiveByCourse.get(k)) lastActiveByCourse.set(k, t);
    };

    lessonRows.forEach((row) => {
      const k = String(row.course);
      if (!validVideosByCourse.get(k)?.has(String(row.video))) return;
      if (!doneVideosByCourse.has(k)) doneVideosByCourse.set(k, new Set());
      doneVideosByCourse.get(k).add(String(row.video));
      touch(k, row.completedAt);
    });

    const passedAssessmentsByCourse = new Map();
    attemptRows.forEach((row) => {
      const k = String(row.course);
      const aId = String(row.assessment);
      const threshold = passingByAssessment.get(aId);
      if (threshold !== undefined && row.percentage >= threshold && assessmentsByCourse.get(k)?.has(aId)) {
        if (!passedAssessmentsByCourse.has(k)) passedAssessmentsByCourse.set(k, new Set());
        passedAssessmentsByCourse.get(k).add(aId);
      }
      touch(k, row.submittedAt);
    });

    return res.json(enrollments.map((enrollment) => {
      const k = String(enrollment.course);
      const totalVideos = validVideosByCourse.get(k)?.size || 0;
      const totalAssessments = assessmentsByCourse.get(k)?.size || 0;
      const completedVideos = doneVideosByCourse.get(k)?.size || 0;
      const passedAssessments = passedAssessmentsByCourse.get(k)?.size || 0;
      const totalActivities = totalVideos + totalAssessments;
      const completed = completedVideos + passedAssessments;
      const progress = totalActivities > 0 ? Math.min(100, Math.round((completed / totalActivities) * 100)) : 0;
      const status = progress === 100 && totalActivities > 0
        ? 'completed'
        : completed > 0
          ? 'in_progress'
          : 'not_started';
      const active = lastActiveByCourse.get(k) || new Date(enrollment.enrolledAt).getTime();
      return {
        courseId: k,
        completedVideos,
        totalVideos,
        passedAssessments,
        totalAssessments,
        completed,
        totalActivities,
        progress,
        status,
        lastActiveAt: new Date(active),
      };
    }));
  } catch (error) { return res.status(500).json({ message: error.message || 'Server error' }); }
};

module.exports = { getMyProgress, getMyAssessmentProgress, getMyCourseProgress, completeLesson };
