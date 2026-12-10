const mongoose = require('mongoose');
const User = require('../models/User');
const Course = require('../models/Course');
const { buildLearnerRows, buildLearnerSummaries, averageCourseRating, monthlyVideoViews, videoViewStats, progressStats, progressPeriodRows } = require('../utils/learnerProgress');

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

/**
 * GET /api/instructors/overview
 * Instructor dashboard figures computed from enrolments, lesson progress,
 * assessment attempts, video views and course ratings.
 */
const getOverview = async (req, res) => {
  try {
    const courses = await Course.find({ instructor: req.user._id }).select('_id isPublished').lean();
    const courseIds = courses.map((course) => course._id);
    const [students, avgRating, monthlyViews, viewStats, progress] = await Promise.all([
      buildLearnerSummaries(courseIds),
      averageCourseRating(courseIds),
      monthlyVideoViews(courseIds),
      videoViewStats(courseIds),
      progressStats(courseIds),
    ]);
    return res.json({
      courses: courses.length,
      published: courses.filter((course) => course.isPublished).length,
      activeStudents: students.length,
      avgRating,
      monthlyViews,
      totalLessons: progress.totalLessons,
      lessonLearners: progress.uniqueLearners,
      monthlyProgress: progress.monthlyLessons,
      weeklyProgress: progress.weeklyLessons,
      totalViews: viewStats.totalViews,
      uniqueViewers: viewStats.uniqueViewers,
      weeklyViews: viewStats.weeklyViews,
      topVideos: viewStats.topVideos,
      recentViewers: viewStats.recentViewers,
      students: students.slice(0, 5),
    });
  } catch (error) { return res.status(500).json({ message: error.message || 'Server error' }); }
};

/**
 * GET /api/instructors/courses/:courseId/students
 */
const getCourseStudents = async (req, res) => {
  try {
    const { courseId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(courseId)) return res.status(404).json({ message: 'Course not found' });
    const course = await Course.findById(courseId).select('instructor');
    if (!course) return res.status(404).json({ message: 'Course not found' });
    if (!['admin', 'superAdmin'].includes(req.user.role) && String(course.instructor) !== String(req.user._id)) {
      return res.status(403).json({ message: 'You can only view students of your own courses' });
    }
    const rows = await buildLearnerRows([course._id]);
    return res.json(rows.map((row) => ({
      _id: row.learner._id,
      name: row.learner.name,
      email: row.learner.email,
      progress: row.progress,
      completed: row.completed,
      totalActivities: row.totalActivities,
      enrolledAt: row.enrolledAt,
      lastActiveAt: row.lastActiveAt,
    })));
  } catch (error) { return res.status(500).json({ message: error.message || 'Server error' }); }
};

/**
 * GET /api/instructors/progress?start=&end=
 * Learners who completed lessons in the given date range, with their
 * overall progress in the instructor's courses.
 */
const getProgress = async (req, res) => {
  try {
    const { start, end } = req.query;
    const from = new Date(start);
    const to = new Date(end);
    if (!start || !end || Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
      return res.status(400).json({ message: 'Valid start and end dates are required' });
    }

    const courses = await Course.find({ instructor: req.user._id }).select('_id').lean();
    const courseIds = courses.map((course) => course._id);
    const [rows, summaries] = await Promise.all([
      progressPeriodRows(courseIds, from, to),
      buildLearnerSummaries(courseIds),
    ]);
    const progressByLearner = new Map(summaries.map((row) => [String(row._id), row.progress]));

    return res.json(rows.map((row) => ({
      ...row,
      progress: progressByLearner.get(row.learnerId) ?? 0,
    })));
  } catch (error) { return res.status(500).json({ message: error.message || 'Server error' }); }
};

module.exports = { listInstructorVerification, updateInstructorVerification, getMyVerification, getOverview, getCourseStudents, getProgress };
