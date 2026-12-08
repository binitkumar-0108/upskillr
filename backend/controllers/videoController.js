const mongoose = require('mongoose');
const Video = require('../models/Video');
const Course = require('../models/Course');
const { extractYouTubeId, getThumbnailUrl } = require('../utils/youtube');
const Enrollment = require('../models/Enrollment');
const VideoView = require('../models/VideoView');
const LessonProgress = require('../models/LessonProgress');
const User = require('../models/User');
const Assessment = require('../models/Assessment');
const AssessmentAttempt = require('../models/AssessmentAttempt');
const { buildLectureAccess, getLectureAccess } = require('../utils/lectureAccess');

/**
 * 1. getVideosByCourse
 * Returns all videos belonging to a course, sorted by order ascending.
 * Learners only receive the video link of lectures they have unlocked, so the
 * sequential unlock rule is enforced by the API, not just by the UI.
 */
const getVideosByCourse = async (req, res) => {
  try {
    const { courseId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(courseId)) {
      return res.status(400).json({ message: 'Invalid course ID' });
    }

    const videos = await Video.find({ course: courseId }).populate('addedBy', 'name role').sort({ order: 1 });
    const course = await Course.findById(courseId).select('modules instructor isPublished');
    const assessments = await Assessment.find({ course: courseId }).select('video lectureNumber').lean();
    const assessmentByVideo = new Map(assessments.map((row) => [String(row.video), row]));
    const enrolled = req.user.role !== 'learner' || await Enrollment.exists({ learner: req.user._id, course: courseId });
    if (req.user.role === 'learner' && !enrolled && (!course?.isPublished || !await User.exists({ _id: course.instructor, role: 'instructor', verificationStatus: 'verified', isActive: { $ne: false } }))) return res.status(404).json({ message: 'Course not found' });

    const access = req.user.role === 'learner' && enrolled
      ? await buildLectureAccess(courseId, req.user._id)
      : null;

    return res.status(200).json(videos.map((video) => {
      const data = video.toObject();
      const lecture = access ? access.get(String(video._id)) : null;
      const locked = Boolean(lecture && !lecture.videoUnlocked);
      if (!enrolled || locked) delete data.youtubeId;
      const assessment = assessmentByVideo.get(String(video._id));
      return {
        ...data,
        moduleTitle: course?.modules.find((m) => String(m._id) === String(video.module))?.title || null,
        hasAssessment: Boolean(assessment),
        assessmentId: assessment ? String(assessment._id) : null,
        locked,
        assessmentLocked: Boolean(assessment && lecture && !lecture.assessmentUnlocked),
      };
    }));
  } catch (error) {
    return res.status(500).json({ message: error.message || 'Server error' });
  }
};

/**
 * 2. addVideo
 * Validates course existence and YouTube URL, generates thumbnail, and creates a video.
 * The instructor supplies the video link and title; the new lecture is appended last.
 */
const addVideo = async (req, res) => {
  try {
    const { courseId } = req.params;
    const { title, youtubeUrl, description, subtitle, duration } = req.body;

    if (!mongoose.Types.ObjectId.isValid(courseId)) {
      return res.status(404).json({ message: 'Course not found' });
    }

    const course = await Course.findById(courseId);
    if (!course) {
      return res.status(404).json({ message: 'Course not found' });
    }
    if (req.user.role === 'instructor' && String(course.instructor) !== String(req.user._id)) return res.status(403).json({ message: 'You can only add videos to your own courses' });

    if (typeof title !== 'string' || !title.trim()) {
      return res.status(400).json({ message: 'Video title is required' });
    }

    const youtubeId = extractYouTubeId(youtubeUrl);
    if (!youtubeId) {
      return res.status(400).json({ message: 'Invalid YouTube URL' });
    }

    const moduleId = req.body.module || null;
    if (moduleId && !course.modules.some((module) => String(module._id) === String(moduleId))) {
      return res.status(400).json({ message: 'Module does not belong to this course' });
    }

    const last = await Video.findOne({ course: courseId }).sort({ order: -1 }).select('order').lean();
    const thumbnail = getThumbnailUrl(youtubeId);

    const video = new Video({
      course: courseId,
      title: title.trim(),
      youtubeId,
      thumbnail,
      description,
      subtitle: typeof subtitle === 'string' && subtitle.trim() ? subtitle.trim() : undefined,
      duration: typeof duration === 'string' && duration.trim() ? duration.trim() : undefined,
      order: (last?.order ?? -1) + 1,
      module: moduleId || undefined,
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
    if (req.user.role === 'learner') {
      if (!await Enrollment.exists({ learner: req.user._id, course: video.course })) return res.status(403).json({ message: 'Enroll in this course to access its videos' });
      const access = await getLectureAccess(video, req.user._id);
      if (!access.videoUnlocked) return res.status(403).json({ message: 'Finish the previous lecture to unlock this one' });
    }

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
    await AssessmentAttempt.deleteMany({ video: id });
    await Assessment.deleteMany({ video: id });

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
    const access = await getLectureAccess(video, req.user._id);
    if (!access.videoUnlocked) return res.status(403).json({ message: 'Finish the previous lecture to unlock this one' });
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
