const User = require('../models/User');
const Course = require('../models/Course');
const Enrollment = require('../models/Enrollment');
const VideoView = require('../models/VideoView');

const WEEKS = 8;

const startOfWeek = (value) => {
  const date = new Date(value);
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
  return date;
};

const getPlatformSummary = async (_req, res) => {
  try {
    const currentWeekStart = startOfWeek(new Date());
    const firstWeekStart = new Date(currentWeekStart);
    firstWeekStart.setDate(firstWeekStart.getDate() - (WEEKS - 1) * 7);

    const [totalUsers, activeUserCount, learnerCount, instructorCount, adminCount, superAdminCount, totalCourses, publishedCourses, totalEnrollments, recentUsers, recentCourses, recentViews, recentPublications, monthlyEnrollments, weeklyEnrollments] = await Promise.all([
      User.countDocuments(), User.countDocuments({ isActive: { $ne: false } }), User.countDocuments({ role: 'learner' }), User.countDocuments({ role: 'instructor' }),
      User.countDocuments({ role: 'admin' }), User.countDocuments({ role: 'superAdmin' }), Course.countDocuments(),
      Course.countDocuments({ isPublished: true }), Enrollment.countDocuments(),
      User.find().select('name email role isActive createdAt').sort({ createdAt: -1 }).limit(5).lean(),
      Course.find().select('title category instructor createdAt isPublished').populate('instructor', 'name email').sort({ createdAt: -1 }).limit(5).lean(),
      VideoView.find().populate('learner', 'name').populate('video', 'title').sort({ lastViewedAt: -1 }).limit(5).lean(),
      Course.find({ 'publicationHistory.0': { $exists: true } }).select('title publicationHistory').populate('publicationHistory.changedBy', 'name role').sort({ updatedAt: -1 }).limit(8).lean(),
      Enrollment.aggregate([{ $match: { enrolledAt: { $gte: new Date(new Date().getFullYear(), 0, 1) } } }, { $group: { _id: { $month: '$enrolledAt' }, count: { $sum: 1 } } }]),
      Enrollment.find({ enrolledAt: { $gte: firstWeekStart } }).select('enrolledAt').lean(),
    ]);

    const enrollmentTrend = Array(12).fill(0);
    monthlyEnrollments.forEach(({ _id, count }) => { enrollmentTrend[_id - 1] = count; });

    const weeklyTrend = Array.from({ length: WEEKS }, (_, index) => {
      const weekStart = new Date(firstWeekStart);
      weekStart.setDate(weekStart.getDate() + index * 7);
      return { weekStart, count: 0 };
    });
    weeklyEnrollments.forEach((row) => {
      const index = Math.round((startOfWeek(row.enrolledAt) - firstWeekStart) / (7 * 86400000));
      if (index >= 0 && index < WEEKS) weeklyTrend[index].count += 1;
    });

    const activity = [
      ...recentUsers.map((u) => ({ id: `user-${u._id}`, text: `${u.name} joined as ${u.role}`, at: u.createdAt, type: 'user' })),
      ...recentCourses.map((c) => ({ id: `course-${c._id}`, text: `${c.instructor?.name || 'An instructor'} created ${c.title}`, at: c.createdAt, type: 'course' })),
      ...recentViews.map((v) => ({ id: `view-${v._id}`, text: `${v.learner?.name || 'A learner'} viewed ${v.video?.title || 'a video'}`, at: v.lastViewedAt, type: 'view' })),
      ...recentPublications.flatMap((course) => {
        const event = course.publicationHistory?.at(-1);
        return event ? [{ id: `publication-${course._id}-${event._id}`, text: `${event.changedBy?.name || 'A staff member'} ${event.isPublished ? 'published' : 'unpublished'} ${course.title}`, at: event.changedAt, type: 'publication' }] : [];
      }),
    ].sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, 8);

    return res.json({
      counts: { totalUsers, activeUserCount, learnerCount, instructorCount, adminCount, superAdminCount, totalCourses, publishedCourses, totalEnrollments },
      recentUsers: recentUsers.map((user) => ({ ...user, isActive: user.isActive !== false })),
      recentCourses,
      recentViews,
      activity,
      enrollmentTrend,
      weeklyTrend,
    });
  } catch (error) { return res.status(500).json({ message: error.message || 'Server error' }); }
};

const getEnrollments = async (req, res) => {
  try {
    const { start, end } = req.query;
    const filter = {};
    if (start || end) {
      const from = start ? new Date(start) : null;
      const to = end ? new Date(end) : null;
      if ((from && Number.isNaN(from.getTime())) || (to && Number.isNaN(to.getTime()))) {
        return res.status(400).json({ message: 'Invalid date range' });
      }
      filter.enrolledAt = {};
      if (from) filter.enrolledAt.$gte = from;
      if (to) filter.enrolledAt.$lt = to;
    }

    const rows = await Enrollment.find(filter)
      .populate('learner', 'name email')
      .populate({ path: 'course', select: 'title instructor', populate: { path: 'instructor', select: 'name' } })
      .sort({ enrolledAt: -1 })
      .limit(200)
      .lean();

    return res.json(rows
      .filter((row) => row.learner && row.course)
      .map((row) => ({
        _id: String(row._id),
        learnerName: row.learner.name,
        learnerEmail: row.learner.email,
        courseTitle: row.course.title,
        instructorName: row.course.instructor?.name || 'Unassigned',
        enrolledAt: row.enrolledAt,
      })));
  } catch (error) { return res.status(500).json({ message: error.message || 'Server error' }); }
};

module.exports = { getPlatformSummary, getEnrollments };
