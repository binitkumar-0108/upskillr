const mongoose = require('mongoose');
const Course = require('../models/Course');
const Video = require('../models/Video');
const Enrollment = require('../models/Enrollment');
const LessonProgress = require('../models/LessonProgress');
const CourseRating = require('../models/CourseRating');

const getCourseRatings = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.courseId)) return res.status(404).json({ message: 'Course not found' });
    const course = await Course.findById(req.params.courseId).select('_id');
    if (!course) return res.status(404).json({ message: 'Course not found' });
    const [rows, own] = await Promise.all([
      CourseRating.find({ course: course._id }).populate('learner', 'name').sort({ updatedAt: -1 }).lean(),
      req.user.role === 'learner' ? CourseRating.findOne({ course: course._id, learner: req.user._id }).lean() : null,
    ]);
    const ratings = rows.map((row) => ({ _id: String(row._id), rating: row.rating, review: row.review, createdAt: row.createdAt, learnerName: row.learner?.name || 'Learner' }));
    const myRating = own ? { rating: own.rating, review: own.review, createdAt: own.createdAt } : null;
    return res.json({ ratings, myRating });
  } catch (error) { return res.status(500).json({ message: error.message || 'Server error' }); }
};

const submitCourseRating = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.courseId)) return res.status(404).json({ message: 'Course not found' });
    const rating = Number(req.body.rating);
    const review = typeof req.body.review === 'string' ? req.body.review.trim() : '';
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) return res.status(400).json({ message: 'Rating must be an integer from 1 to 5' });
    if (review.length > 1500) return res.status(400).json({ message: 'Review must be 1500 characters or less' });
    const course = await Course.findById(req.params.courseId).select('_id');
    if (!course) return res.status(404).json({ message: 'Course not found' });
    if (!await Enrollment.exists({ learner: req.user._id, course: course._id })) return res.status(403).json({ message: 'Enroll in this course before leaving a review' });
    const videos = await Video.find({ course: course._id }).select('_id').lean();
    if (videos.length === 0) return res.status(400).json({ message: 'Complete the course lessons before rating it' });
    const completedCount = await LessonProgress.countDocuments({ learner: req.user._id, course: course._id, video: { $in: videos.map((video) => video._id) } });
    if (completedCount < videos.length) return res.status(403).json({ message: 'Complete all course lessons before rating it' });
    const saved = await CourseRating.findOneAndUpdate(
      { learner: req.user._id, course: course._id },
      { $set: { rating, review } },
      { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true }
    );
    return res.status(200).json({ rating: saved.rating, review: saved.review, createdAt: saved.createdAt });
  } catch (error) { return res.status(500).json({ message: error.message || 'Server error' }); }
};

module.exports = { getCourseRatings, submitCourseRating };
