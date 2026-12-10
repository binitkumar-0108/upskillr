const mongoose = require('mongoose');
const Course = require('../models/Course');
const Video = require('../models/Video');
const Assessment = require('../models/Assessment');
const Enrollment = require('../models/Enrollment');
const LessonProgress = require('../models/LessonProgress');
const AssessmentAttempt = require('../models/AssessmentAttempt');
const VideoView = require('../models/VideoView');
const CourseRating = require('../models/CourseRating');

const key = (...parts) => parts.map(String).join('_');

/**
 * Per-learner, per-course progress built from real records:
 * every lecture video and every assessment counts as one activity.
 */
const buildLearnerRows = async (courseIds) => {
  if (!courseIds.length) return [];
  const [courses, videos, assessments, enrollments] = await Promise.all([
    Course.find({ _id: { $in: courseIds } }).select('_id title').lean(),
    Video.find({ course: { $in: courseIds } }).select('_id course').lean(),
    Assessment.find({ course: { $in: courseIds } }).select('_id course passingScore').lean(),
    Enrollment.find({ course: { $in: courseIds } }).populate('learner', 'name email').sort({ enrolledAt: -1 }).lean(),
  ]);
  if (!enrollments.length) return [];

  const learnerIds = [...new Set(enrollments.map((row) => row.learner?._id).filter(Boolean).map(String))];
  const [progressRows, attemptRows, viewRows] = await Promise.all([
    LessonProgress.find({ course: { $in: courseIds }, learner: { $in: learnerIds } }).select('learner course completedAt').lean(),
    AssessmentAttempt.find({ course: { $in: courseIds }, learner: { $in: learnerIds } })
      .select('learner course assessment percentage submittedAt')
      .lean(),
    VideoView.find({ course: { $in: courseIds }, learner: { $in: learnerIds } }).select('learner course lastViewedAt').lean(),
  ]);

  const courseTitles = new Map(courses.map((course) => [String(course._id), course.title]));
  const activitiesByCourse = new Map(courseIds.map((id) => [String(id), 0]));
  videos.forEach((row) => activitiesByCourse.set(String(row.course), (activitiesByCourse.get(String(row.course)) || 0) + 1));
  assessments.forEach((row) => activitiesByCourse.set(String(row.course), (activitiesByCourse.get(String(row.course)) || 0) + 1));
  const passingScoreByAssessment = new Map(assessments.map((row) => [String(row._id), row.passingScore ?? 60]));

  const doneVideos = new Map();
  const lastActive = new Map();
  const tally = (k) => doneVideos.get(k) || 0;
  const touch = (k, date) => {
    if (!date) return;
    const time = new Date(date).getTime();
    if (!lastActive.has(k) || time > lastActive.get(k)) lastActive.set(k, time);
  };

  progressRows.forEach((row) => {
    const k = key(row.learner, row.course);
    doneVideos.set(k, tally(k) + 1);
    touch(k, row.completedAt);
  });
  const passedByKey = new Map();
  attemptRows.forEach((row) => {
    const k = key(row.learner, row.course);
    const threshold = passingScoreByAssessment.get(String(row.assessment));
    if (threshold !== undefined && row.percentage >= threshold) {
      if (!passedByKey.has(k)) passedByKey.set(k, new Set());
      passedByKey.get(k).add(String(row.assessment));
    }
    touch(k, row.submittedAt);
  });
  viewRows.forEach((row) => touch(key(row.learner, row.course), row.lastViewedAt));

  return enrollments
    .filter((row) => row.learner)
    .map((row) => {
      const k = key(row.learner._id, row.course);
      const totalActivities = activitiesByCourse.get(String(row.course)) || 0;
      const completed = tally(k) + (passedByKey.get(k)?.size || 0);
      const progress = totalActivities ? Math.min(100, Math.round((completed / totalActivities) * 100)) : 0;
      const active = lastActive.get(k) || new Date(row.enrolledAt || row.createdAt).getTime();
      return {
        learner: { _id: String(row.learner._id), name: row.learner.name, email: row.learner.email },
        courseId: String(row.course),
        courseTitle: courseTitles.get(String(row.course)) || '',
        enrolledAt: row.enrolledAt,
        progress,
        completed,
        totalActivities,
        lastActiveAt: new Date(active),
      };
    });
};

/**
 * One row per learner across the given courses, with progress summed over
 * every course the learner is enrolled in.
 */
const buildLearnerSummaries = async (courseIds) => {
  const rows = await buildLearnerRows(courseIds);
  const byLearner = new Map();
  rows.forEach((row) => {
    const current = byLearner.get(row.learner._id) || {
      ...row.learner,
      courseCount: 0,
      completed: 0,
      totalActivities: 0,
      lastActiveAt: row.lastActiveAt,
    };
    current.courseCount += 1;
    current.completed += row.completed;
    current.totalActivities += row.totalActivities;
    if (row.lastActiveAt > current.lastActiveAt) current.lastActiveAt = row.lastActiveAt;
    byLearner.set(row.learner._id, current);
  });
  return [...byLearner.values()]
    .map(({ completed, totalActivities, ...row }) => ({
      ...row,
      progress: totalActivities ? Math.min(100, Math.round((completed / totalActivities) * 100)) : 0,
    }))
    .sort((a, b) => b.lastActiveAt - a.lastActiveAt);
};

const averageCourseRating = async (courseIds) => {
  if (!courseIds.length) return null;
  const [result] = await CourseRating.aggregate([
    { $match: { course: { $in: courseIds } } },
    { $group: { _id: null, average: { $avg: '$rating' } } },
  ]);
  return result ? Math.round(result.average * 10) / 10 : null;
};

const startOfWeek = (value) => {
  const date = new Date(value);
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
  return date;
};

const monthlyVideoViews = async (courseIds) => {
  const months = Array.from({ length: 12 }, (_, index) => ({ month: index + 1, value: 0 }));
  if (!courseIds.length) return months;
  const start = new Date(new Date().getFullYear(), 0, 1);
  const rows = await VideoView.aggregate([
    { $match: { course: { $in: courseIds.map((id) => new mongoose.Types.ObjectId(String(id))), }, lastViewedAt: { $gte: start } } },
    { $group: { _id: { $month: '$lastViewedAt' }, views: { $sum: '$views' } } },
  ]);
  rows.forEach((row) => { months[row._id - 1].value = row.views; });
  return months;
};

/**
 * Views per week for the newest `weeks` weeks, plus the total and the number
 * of learners who watched at least one video.
 */
const videoViewStats = async (courseIds, weeks = 8) => {
  const currentWeekStart = startOfWeek(new Date());
  const firstWeekStart = new Date(currentWeekStart);
  firstWeekStart.setDate(firstWeekStart.getDate() - (weeks - 1) * 7);

  if (!courseIds.length) {
    return {
      totalViews: 0,
      uniqueViewers: 0,
      weeklyViews: Array.from({ length: weeks }, (_, index) => {
        const weekStart = new Date(firstWeekStart);
        weekStart.setDate(weekStart.getDate() + index * 7);
        return { weekStart, value: 0 };
      }),
      topVideos: [],
      recentViewers: [],
    };
  }

  const ids = courseIds.map((id) => new mongoose.Types.ObjectId(String(id)));
  const [weeklyRows, totals, topVideos, recentViewers, viewerIds] = await Promise.all([
    VideoView.find({ course: { $in: ids }, lastViewedAt: { $gte: firstWeekStart } }).select('lastViewedAt views').lean(),
    VideoView.aggregate([{ $match: { course: { $in: ids } } }, { $group: { _id: null, views: { $sum: '$views' } } }]),
    VideoView.aggregate([
      { $match: { course: { $in: ids } } },
      { $group: { _id: '$video', views: { $sum: '$views' }, learners: { $addToSet: '$learner' }, lastViewedAt: { $max: '$lastViewedAt' } } },
      { $sort: { views: -1 } },
      { $limit: 5 },
      { $lookup: { from: 'videos', localField: '_id', foreignField: '_id', as: 'video' } },
      { $unwind: '$video' },
      { $lookup: { from: 'courses', localField: 'video.course', foreignField: '_id', as: 'course' } },
      { $unwind: { path: '$course', preserveNullAndEmptyArrays: true } },
      { $project: { _id: 0, videoId: '$_id', title: '$video.title', courseTitle: '$course.title', views: 1, learners: { $size: '$learners' }, lastViewedAt: 1 } },
    ]),
    VideoView.find({ course: { $in: ids } })
      .populate('learner', 'name email')
      .populate('video', 'title')
      .sort({ lastViewedAt: -1 })
      .limit(6)
      .lean(),
    VideoView.distinct('learner', { course: { $in: ids } }),
  ]);

  const weeklyViews = Array.from({ length: weeks }, (_, index) => {
    const weekStart = new Date(firstWeekStart);
    weekStart.setDate(weekStart.getDate() + index * 7);
    return { weekStart, value: 0 };
  });
  weeklyRows.forEach((row) => {
    const index = Math.round((startOfWeek(row.lastViewedAt) - firstWeekStart) / (7 * 86400000));
    if (index >= 0 && index < weeks) weeklyViews[index].value += row.views || 0;
  });

  return {
    totalViews: totals[0]?.views || 0,
    uniqueViewers: viewerIds.length,
    weeklyViews,
    topVideos,
    recentViewers: recentViewers
      .filter((row) => row.learner && row.video)
      .map((row) => ({
        _id: String(row._id),
        learnerName: row.learner.name,
        learnerEmail: row.learner.email,
        videoTitle: row.video.title,
        views: row.views,
        lastViewedAt: row.lastViewedAt,
      })),
  };
};

/**
 * Lessons completed per month (this year) and per week (newest `weeks` weeks),
 * with the total number of completed lessons and the learners who have any.
 */
const progressStats = async (courseIds, weeks = 8) => {
  const currentWeekStart = startOfWeek(new Date());
  const firstWeekStart = new Date(currentWeekStart);
  firstWeekStart.setDate(firstWeekStart.getDate() - (weeks - 1) * 7);

  const monthlyLessons = Array(12).fill(0);
  const weeklyLessons = Array.from({ length: weeks }, (_, index) => {
    const weekStart = new Date(firstWeekStart);
    weekStart.setDate(weekStart.getDate() + index * 7);
    return { weekStart, value: 0 };
  });

  if (!courseIds.length) return { totalLessons: 0, uniqueLearners: 0, monthlyLessons, weeklyLessons };

  const ids = courseIds.map((id) => new mongoose.Types.ObjectId(String(id)));
  const yearStart = new Date(new Date().getFullYear(), 0, 1);
  const [monthlyRows, weeklyRows, learnerIds, totalLessons] = await Promise.all([
    LessonProgress.aggregate([
      { $match: { course: { $in: ids }, completedAt: { $gte: yearStart } } },
      { $group: { _id: { $month: '$completedAt' }, count: { $sum: 1 } } },
    ]),
    LessonProgress.find({ course: { $in: ids }, completedAt: { $gte: firstWeekStart } }).select('completedAt').lean(),
    LessonProgress.distinct('learner', { course: { $in: ids } }),
    LessonProgress.countDocuments({ course: { $in: ids } }),
  ]);

  monthlyRows.forEach((row) => { monthlyLessons[row._id - 1] = row.count; });
  weeklyRows.forEach((row) => {
    const index = Math.round((startOfWeek(row.completedAt) - firstWeekStart) / (7 * 86400000));
    if (index >= 0 && index < weeks) weeklyLessons[index].value += 1;
  });

  return { totalLessons, uniqueLearners: learnerIds.length, monthlyLessons, weeklyLessons };
};

/**
 * Learners who completed at least one lesson between `start` and `end`
 * (end exclusive), with their lesson count in that period.
 */
const progressPeriodRows = async (courseIds, start, end) => {
  if (!courseIds.length) return [];
  const ids = courseIds.map((id) => new mongoose.Types.ObjectId(String(id)));
  const rows = await LessonProgress.find({ course: { $in: ids }, completedAt: { $gte: start, $lt: end } })
    .populate('learner', 'name email')
    .populate('video', 'title')
    .sort({ completedAt: -1 })
    .limit(200)
    .lean();

  const byLearner = new Map();
  rows.forEach((row) => {
    if (!row.learner) return;
    const id = String(row.learner._id);
    const entry = byLearner.get(id) || {
      learnerId: id,
      learnerName: row.learner.name,
      learnerEmail: row.learner.email,
      lessons: 0,
      videos: [],
      lastCompletedAt: row.completedAt,
    };
    entry.lessons += 1;
    if (row.video?.title && entry.videos.length < 3) entry.videos.push(row.video.title);
    byLearner.set(id, entry);
  });
  return [...byLearner.values()];
};

module.exports = { buildLearnerRows, buildLearnerSummaries, averageCourseRating, monthlyVideoViews, videoViewStats, progressStats, progressPeriodRows };
