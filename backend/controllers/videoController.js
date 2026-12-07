const mongoose = require('mongoose');
const Video = require('../models/Video');
const Course = require('../models/Course');
const { extractYouTubeId, getThumbnailUrl } = require('../utils/youtube');
const Enrollment = require('../models/Enrollment');
const VideoView = require('../models/VideoView');
const LessonProgress = require('../models/LessonProgress');
const User = require('../models/User');

/**
 * 1. getVideosByCourse
 * Returns all videos belonging to a course, sorted by order ascending.
 */
const getVideosByCourse = async (req, res) => {
  try {
    const { courseId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(courseId)) {
      return res.status(400).json({ message: 'Invalid course ID' });
    }

    const videos = await Video.find({ course: courseId }).populate('addedBy', 'name role').sort({ order: 1 });
    const course = await Course.findById(courseId).select('modules instructor isPublished');
    const enrolled = req.user.role !== 'learner' || await Enrollment.exists({ learner: req.user._id, course: courseId });
    if (req.user.role === 'learner' && !enrolled && (!course?.isPublished || !await User.exists({ _id: course.instructor, role: 'instructor', verificationStatus: 'verified', isActive: { $ne: false } }))) return res.status(404).json({ message: 'Course not found' });
    return res.status(200).json(videos.map((video) => {
      const data = video.toObject();
      if (!enrolled) delete data.youtubeId;
      return { ...data, moduleTitle: course?.modules.find((m) => String(m._id) === String(video.module))?.title || null };
    }));
  } catch (error) {
    return res.status(500).json({ message: error.message || 'Server error' });
  }
};

/**
 * 2. addVideo
 * Validates course existence and YouTube URL, generates thumbnail, and creates a video.
 */
const addVideo = async (req, res) => {
  try {
    const { courseId } = req.params;
    const { title, youtubeUrl, description } = req.body;

    if (!mongoose.Types.ObjectId.isValid(courseId)) {
      return res.status(404).json({ message: 'Course not found' });
    }

    const course = await Course.findById(courseId);
    if (!course) {
      return res.status(404).json({ message: 'Course not found' });
    }
    if (req.user.role === 'instructor' && String(course.instructor) !== String(req.user._id)) return res.status(403).json({ message: 'You can only add videos to your own courses' });

    const youtubeId = extractYouTubeId(youtubeUrl);
    if (!youtubeId) {
      return res.status(400).json({ message: 'Invalid YouTube URL' });
    }

    const thumbnail = getThumbnailUrl(youtubeId);

    const video = new Video({
      course: courseId,
      title,
      youtubeId,
      thumbnail,
      description,
      module: req.body.module || undefined,
      addedBy: req.user._id,
    });

    await video.save();
    await video.populate('addedBy', 'name role');
    return res.status(201).json(video);
  } catch (error) {
    return res.status(500).json({ message: error.message || 'Server error' });
  }
};

/**
 * 3. getVideoById
 * Returns a single video document by ID.
 */
const getVideoById = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ message: 'Video not found' });
    }

    const video = await Video.findById(id).populate('addedBy', 'name role');
    if (!video) {
      return res.status(404).json({ message: 'Video not found' });
    }
    if (req.user.role === 'learner' && !await Enrollment.exists({ learner: req.user._id, course: video.course })) return res.status(403).json({ message: 'Enroll in this course to access its videos' });

    return res.status(200).json(video);
  } catch (error) {
    return res.status(500).json({ message: error.message || 'Server error' });
  }
};

/**
 * 4. updateVideo
 * Updates only allowed fields (title, description, order) on an existing video.
 */
const updateVideo = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ message: 'Video not found' });
    }

    const video = await Video.findById(id);
    if (!video) {
      return res.status(404).json({ message: 'Video not found' });
    }
    if (req.user.role !== 'instructor' || String((await Course.findById(video.course))?.instructor) !== String(req.user._id)) return res.status(403).json({ message: 'You cannot edit this video' });

    const { title, description, order, module } = req.body;
    if (title !== undefined) video.title = title;
    if (description !== undefined) video.description = description;
    if (order !== undefined) video.order = order;
    if (module !== undefined) {
      if (module && !(await Course.exists({ _id: video.course, 'modules._id': module }))) return res.status(400).json({ message: 'Module does not belong to this course' });
      video.module = module || undefined;
    }

    await video.save();
    await video.populate('addedBy', 'name role');
    return res.status(200).json(video);
  } catch (error) {
    return res.status(500).json({ message: error.message || 'Server error' });
  }
};

/**
 * 5. deleteVideo
 * Deletes a video document by ID.
 */
const deleteVideo = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ message: 'Video not found' });
    }

    const video = await Video.findById(id);
    if (!video) {
      return res.status(404).json({ message: 'Video not found' });
    }
    if (req.user.role === 'instructor' && String((await Course.findById(video.course))?.instructor) !== String(req.user._id)) return res.status(403).json({ message: 'You cannot delete this video' });
    await Video.findByIdAndDelete(id);
    await VideoView.deleteMany({ video: id });
    await LessonProgress.deleteMany({ video: id });

    return res.status(200).json({ message: 'Video deleted successfully' });
  } catch (error) {
    return res.status(500).json({ message: error.message || 'Server error' });
  }
};

const recordVideoView = async (req, res) => {
  try {
    if (req.user.role !== 'learner') return res.status(403).json({ message: 'Only learners can record viewing progress' });
    const video = await Video.findById(req.params.id);
    if (!video) return res.status(404).json({ message: 'Video not found' });
    if (!await Enrollment.exists({ learner: req.user._id, course: video.course })) return res.status(403).json({ message: 'Enroll in this course to record views' });
    const now = new Date();
    const view = await VideoView.findOneAndUpdate(
      { learner: req.user._id, video: video._id },
      { $setOnInsert: { learner: req.user._id, video: video._id, course: video.course, firstViewedAt: now }, $set: { lastViewedAt: now }, $inc: { views: 1 } },
      { upsert: true, new: true }
    );
    return res.json(view);
  } catch (error) { return res.status(500).json({ message: error.message || 'Server error' }); }
};

const getVideoViews = async (req, res) => {
  try {
    const video = await Video.findById(req.params.id).populate('course', 'instructor');
    if (!video) return res.status(404).json({ message: 'Video not found' });
    if (!['admin', 'superAdmin'].includes(req.user.role) && !(req.user.role === 'instructor' && String(video.course.instructor) === String(req.user._id))) return res.status(403).json({ message: 'You cannot view this report' });
    const rows = await VideoView.find({ video: video._id }).populate('learner', 'name email').sort({ lastViewedAt: -1 });
    return res.json(rows.map((r) => ({ learner: r.learner, firstViewedAt: r.firstViewedAt, lastViewedAt: r.lastViewedAt, views: r.views })));
  } catch (error) { return res.status(500).json({ message: error.message || 'Server error' }); }
};

module.exports = {
  getVideosByCourse,
  addVideo,
  getVideoById,
  updateVideo,
  deleteVideo,
  recordVideoView,
  getVideoViews,
};
