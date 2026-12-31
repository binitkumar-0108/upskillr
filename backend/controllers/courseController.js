const mongoose = require('mongoose');
const Course = require('../models/Course');
const Video = require('../models/Video');
const Enrollment = require('../models/Enrollment');
const LessonProgress = require('../models/LessonProgress');
const CourseRating = require('../models/CourseRating');
const User = require('../models/User');
const Assessment = require('../models/Assessment');
const AssessmentAttempt = require('../models/AssessmentAttempt');
const Note = require('../models/Note');
const Document = require('../models/Document');
const { removeStoredFile } = require('../middleware/uploadDocument');

/**
 * 1. getAllCourses
 * Returns all published courses sorted by createdAt descending.
 */
const getAllCourses = async (req, res) => {
  try {
    let query = req.user.role === 'instructor' ? { instructor: req.user._id } : {};
    if (req.user.role === 'learner') {
      const verifiedInstructors = await User.find({ role: 'instructor', verificationStatus: 'verified', isActive: { $ne: false } }).distinct('_id');
      query = { isPublished: true, instructor: { $in: verifiedInstructors } };
    }
    let courseQuery = Course.find(query).sort({ createdAt: -1 });
    if (['admin', 'superAdmin'].includes(req.user.role)) courseQuery = courseQuery.populate('instructor', 'name role verificationStatus');
    const courses = await courseQuery;
    const videoCounts = await Video.aggregate([{ $match: { course: { $in: courses.map((course) => course._id) } } }, { $group: { _id: '$course', count: { $sum: 1 } } }]);
    const counts = new Map(videoCounts.map((item) => [String(item._id), item.count]));
    const assessmentCounts = await Assessment.aggregate([{ $match: { course: { $in: courses.map((course) => course._id) } } }, { $group: { _id: '$course', count: { $sum: 1 } } }]);
    const assessmentCountMap = new Map(assessmentCounts.map((item) => [String(item._id), item.count]));
    const noteCounts = await Note.aggregate([{ $match: { course: { $in: courses.map((course) => course._id) } } }, { $group: { _id: '$course', count: { $sum: 1 } } }]);
    const noteCountMap = new Map(noteCounts.map((item) => [String(item._id), item.count]));
    const docCounts = await Document.aggregate([{ $match: { course: { $in: courses.map((course) => course._id) } } }, { $group: { _id: '$course', count: { $sum: 1 } } }]);
    const docCountMap = new Map(docCounts.map((item) => [String(item._id), item.count]));
    return res.status(200).json(courses.map((course) => ({
      ...course.toObject(),
      videoCount: counts.get(String(course._id)) || 0,
      assessmentCount: assessmentCountMap.get(String(course._id)) || 0,
      noteCount: noteCountMap.get(String(course._id)) || 0,
      documentCount: docCountMap.get(String(course._id)) || 0,
    })));
  } catch (error) {
    return res.status(500).json({ message: error.message || 'Server error' });
  }
};

/**
 * 2. getCourseById
 * Returns a single course by its ID.
 */
const getCourseById = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ message: 'Course not found' });
    }

    let courseQuery = Course.findById(id);
    if (['admin', 'superAdmin'].includes(req.user.role)) courseQuery = courseQuery.populate('instructor', 'name role verificationStatus');
    const course = await courseQuery;
    if (!course) {
      return res.status(404).json({ message: 'Course not found' });
    }

    if (req.user.role === 'learner') {
      const enrolled = await Enrollment.exists({ learner: req.user._id, course: course._id });
      if (!enrolled && (!course.isPublished || !await User.exists({ _id: course.instructor, role: 'instructor', verificationStatus: 'verified', isActive: { $ne: false } }))) return res.status(404).json({ message: 'Course not found' });
    }

    const [videoCount, assessmentCount, noteCount, documentCount] = await Promise.all([
      Video.countDocuments({ course: course._id }),
      Assessment.countDocuments({ course: course._id }),
      Note.countDocuments({ course: course._id }),
      Document.countDocuments({ course: course._id }),
    ]);
    return res.status(200).json({ ...course.toObject(), videoCount, assessmentCount, noteCount, documentCount });
  } catch (error) {
    return res.status(500).json({ message: error.message || 'Server error' });
  }
};

/**
 * 3. createCourse
 * Creates a new Course as a draft so an instructor can review it before publishing.
 */
const createCourse = async (req, res) => {
  try {
    const { title, description, category } = req.body;

    if (!title || !title.trim()) {
      return res.status(400).json({ error: 'Title is required', message: 'Title is required' });
    }

    const course = new Course({
      title: title.trim(),
      description: description ? description.trim() : '',
      category: category ? category.trim() : '',
      isPublished: false,
      instructor: req.user._id,
    });

    await course.save();
    return res.status(201).json(course);
  } catch (error) {
    return res.status(500).json({ error: error.message || 'Server error', message: error.message || 'Server error' });
  }
};

const updateCourse = async (req, res) => {
  try {
    const body = req.body || {};
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(404).json({ message: 'Course not found' });
    const course = await Course.findOne({ _id: req.params.id, instructor: req.user._id });
    if (!course) return res.status(404).json({ message: 'Course not found' });
    if (Object.prototype.hasOwnProperty.call(body, 'isPublished')) return res.status(400).json({ message: 'Use the course publish endpoint to change publication status' });

    if (body.title !== undefined) {
      if (typeof body.title !== 'string' || !body.title.trim()) return res.status(400).json({ message: 'Course title is required' });
      course.title = body.title.trim();
    }
    if (body.description !== undefined) {
      if (typeof body.description !== 'string') return res.status(400).json({ message: 'Course description must be text' });
      course.description = body.description.trim();
    }
    if (body.category !== undefined) {
      if (typeof body.category !== 'string') return res.status(400).json({ message: 'Course category must be text' });
      course.category = body.category.trim();
    }
    await course.save();
    return res.json(course);
  } catch (error) { return res.status(500).json({ message: error.message || 'Server error' }); }
};

const setCoursePublication = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(404).json({ message: 'Course not found' });
    if (typeof req.body?.isPublished !== 'boolean') return res.status(400).json({ message: 'isPublished must be true or false' });
    const course = await Course.findById(req.params.id);
    if (!course) return res.status(404).json({ message: 'Course not found' });
    if (req.user.role === 'instructor' && String(course.instructor) !== String(req.user._id)) return res.status(403).json({ message: 'You can only publish your own courses' });
    if (course.isPublished !== req.body.isPublished) {
      course.isPublished = req.body.isPublished;
      course.publicationHistory.push({ isPublished: req.body.isPublished, changedBy: req.user._id });
      await course.save();
    }
    return res.json(course);
  } catch (error) { return res.status(500).json({ message: error.message || 'Server error' }); }
};

/**
 * 4. deleteCourse
 * Deletes a course by ID and cascades deletion to all associated videos.
 */
const deleteCourse = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ message: 'Course not found' });
    }

    const course = await Course.findById(id);
    if (!course) {
      return res.status(404).json({ message: 'Course not found' });
    }
    if (req.user.role === 'instructor' && String(course.instructor) !== String(req.user._id)) return res.status(403).json({ message: 'You can only delete your own courses' });

    // Cascade delete all videos belonging to this course
    const deleteResult = await Video.deleteMany({ course: id });
    await Enrollment.deleteMany({ course: id });
    await LessonProgress.deleteMany({ course: id });
    await CourseRating.deleteMany({ course: id });
    await AssessmentAttempt.deleteMany({ course: id });
    await Assessment.deleteMany({ course: id });
    await Note.deleteMany({ course: id });
    const courseDocs = await Document.find({ course: id }).select('fileName').lean();
    await Document.deleteMany({ course: id });
    courseDocs.forEach((doc) => removeStoredFile(doc.fileName));
    const VideoView = require('../models/VideoView');
    await VideoView.deleteMany({ course: id });
    const deletedCount = deleteResult.deletedCount || 0;

    // Delete the course itself
    await Course.findByIdAndDelete(id);

    return res.status(200).json({
      message: `Course and ${deletedCount} associated videos deleted`,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message || 'Server error' });
  }
};

module.exports = {
  getAllCourses,
  getCourseById,
  createCourse,
  updateCourse,
  setCoursePublication,
  deleteCourse,
};
