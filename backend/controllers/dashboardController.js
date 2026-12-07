const User = require('../models/User');
const Course = require('../models/Course');
const Enrollment = require('../models/Enrollment');
const VideoView = require('../models/VideoView');

const getPlatformSummary = async (_req, res) => {
  try {
    const [totalUsers, activeUserCount, learnerCount, instructorCount, adminCount, superAdminCount, totalCourses, publishedCourses, totalEnrollments, recentUsers, recentCourses, recentViews, recentPublications, monthlyEnrollments] = await Promise.all([
      User.countDocuments(), User.countDocuments({ isActive: { $ne: false } }), User.countDocuments({ role: 'learner' }), User.countDocuments({ role: 'instructor' }),
      User.countDocuments({ role: 'admin' }), User.countDocuments({ role: 'superAdmin' }), Course.countDocuments(),
      Course.countDocuments({ isPublished: true }), Enrollment.countDocuments(),
      User.find().select('name email role isActive createdAt').sort({ createdAt: -1 }).limit(5).lean(),
      Course.find().select('title category instructor createdAt isPublished').populate('instructor', 'name email').sort({ createdAt: -1 }).limit(5).lean(),
      VideoView.find().populate('learner', 'name').populate('video', 'title').sort({ lastViewedAt: -1 }).limit(5).lean(),
      Course.find({ 'publicationHistory.0': { $exists: true } }).select('title publicationHistory').populate('publicationHistory.changedBy', 'name role').sort({ updatedAt: -1 }).limit(8).lean(),
      Enrollment.aggregate([{ $match: { enrolledAt: { $gte: new Date(new Date().getFullYear(), 0, 1) } } }, { $group: { _id: { $month: '$enrolledAt' }, count: { $sum: 1 } } }]),
    ]);
    const enrollmentTrend = Array(12).fill(0);
    monthlyEnrollments.forEach(({ _id, count }) => { enrollmentTrend[_id - 1] = count; });
    const activity = [
      ...recentUsers.map((u) => ({ id: `user-${u._id}`, text: `${u.name} joined as ${u.role}`, at: u.createdAt, type: 'user' })),
      ...recentCourses.map((c) => ({ id: `course-${c._id}`, text: `${c.instructor?.name || 'An instructor'} created ${c.title}`, at: c.createdAt, type: 'course' })),
      ...recentViews.map((v) => ({ id: `view-${v._id}`, text: `${v.learner?.name || 'A learner'} viewed ${v.video?.title || 'a video'}`, at: v.lastViewedAt, type: 'view' })),
      ...recentPublications.flatMap((course) => {
        const event = course.publicationHistory?.at(-1);
        return event ? [{ id: `publication-${course._id}-${event._id}`, text: `${event.changedBy?.name || 'A staff member'} ${event.isPublished ? 'published' : 'unpublished'} ${course.title}`, at: event.changedAt, type: 'publication' }] : [];
      }),
    ].sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, 8);
    return res.json({ counts: { totalUsers, activeUserCount, learnerCount, instructorCount, adminCount, superAdminCount, totalCourses, publishedCourses, totalEnrollments }, recentUsers: recentUsers.map((user) => ({ ...user, isActive: user.isActive !== false })), recentCourses, recentViews, activity, enrollmentTrend });
  } catch (error) { return res.status(500).json({ message: error.message || 'Server error' }); }
};

module.exports = { getPlatformSummary };
