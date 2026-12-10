const mongoose = require('mongoose');
const Assessment = require('../models/Assessment');
const AssessmentAttempt = require('../models/AssessmentAttempt');
const Video = require('../models/Video');
const Course = require('../models/Course');
const Enrollment = require('../models/Enrollment');
const { getLectureAccess } = require('../utils/lectureAccess');

const validateQuestions = (questions) => {
  if (!Array.isArray(questions) || questions.length === 0) return 'Add at least one question';
  if (questions.length > 50) return 'An assessment can have at most 50 questions';
  const seen = new Set();
  for (const [index, question] of questions.entries()) {
    const prompt = typeof question?.prompt === 'string' ? question.prompt.trim() : '';
    if (!prompt) return `Question ${index + 1} needs a question text`;
    if (seen.has(prompt.toLowerCase())) return `Question ${index + 1} repeats another question`;
    seen.add(prompt.toLowerCase());
    if (!Array.isArray(question.options) || question.options.length !== 4) return `Question ${index + 1} needs exactly four options`;
    if (question.options.some((option) => typeof option !== 'string' || !option.trim())) return `Question ${index + 1} has an empty option`;
    if (!Number.isInteger(question.correctIndex) || question.correctIndex < 0 || question.correctIndex > 3) {
      return `Question ${index + 1} needs one correct answer`;
    }
  }
  return null;
};

const normaliseQuestions = (questions) => questions.map((question, index) => ({
  order: index + 1,
  prompt: question.prompt.trim(),
  options: question.options.map((option) => option.trim()),
  correctIndex: question.correctIndex,
}));

const parsePassingScore = (value) => {
  if (value === undefined || value === '') return 60;
  const passingScore = Number(value);
  return Number.isFinite(passingScore) && passingScore >= 1 && passingScore <= 100 ? passingScore : null;
};

/**
 * Learner access: enrolment is required. An assessment attached to a lecture keeps the
 * lecture unlock rule; a course-level assessment opens to every enrolled learner.
 */
const loadForLearner = async (req) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) return { status: 404, message: 'Assessment not found' };
  const assessment = await Assessment.findById(id).select('+questions.correctIndex');
  if (!assessment) return { status: 404, message: 'Assessment not found' };
  if (!await Enrollment.exists({ learner: req.user._id, course: assessment.course })) {
    return { status: 403, message: 'Enroll in this course to access its assessments' };
  }
  if (assessment.video) {
    const video = await Video.findById(assessment.video).select('_id course order');
    if (!video) return { status: 404, message: 'Assessment not found' };
    const access = await getLectureAccess(video, req.user._id);
    if (!access.videoUnlocked) return { status: 403, message: 'Finish the previous lecture to unlock this one' };
    if (!access.assessmentUnlocked) return { status: 403, message: 'Watch this lecture video before starting its assessment' };
  }
  return { assessment };
};

const loadForAuthor = async (req) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) return { status: 404, message: 'Assessment not found' };
  const assessment = await Assessment.findById(id).select('+questions.correctIndex');
  if (!assessment) return { status: 404, message: 'Assessment not found' };
  const course = await Course.findById(assessment.course).select('instructor');
  if (!course) return { status: 404, message: 'Course not found' };
  const allowed = ['admin', 'superAdmin'].includes(req.user.role)
    || (req.user.role === 'instructor' && String(course.instructor) === String(req.user._id));
  if (!allowed) return { status: 403, message: 'You can only manage assessments for your own courses' };
  return { assessment, course };
};

const summariseAttempt = (attempt) => ({
  score: attempt.score,
  total: attempt.total,
  percentage: attempt.percentage,
  passed: attempt.passed,
  submittedAt: attempt.submittedAt,
});

/**
 * GET /api/courses/:courseId/assessments
 * Titles and sizes only; the answer key is never selected here.
 */
const listCourseAssessments = async (req, res) => {
  try {
    const { courseId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(courseId)) return res.status(404).json({ message: 'Course not found' });
    const course = await Course.findById(courseId).select('instructor isPublished');
    if (!course) return res.status(404).json({ message: 'Course not found' });
    if (req.user.role === 'learner') {
      const enrolled = await Enrollment.exists({ learner: req.user._id, course: courseId });
      if (!enrolled && !course.isPublished) return res.status(404).json({ message: 'Course not found' });
    }
    const rows = await Assessment.find({ course: courseId }).sort({ order: 1, createdAt: 1 }).lean();
    return res.json(rows.map((row) => ({
      _id: String(row._id),
      courseId: String(row.course),
      videoId: row.video ? String(row.video) : null,
      lectureNumber: row.lectureNumber ?? null,
      title: row.title || 'Assessment',
      passingScore: row.passingScore ?? 60,
      order: row.order ?? 0,
      questionCount: row.questions?.length || 0,
    })));
  } catch (error) { return res.status(500).json({ message: error.message || 'Server error' }); }
};

/**
 * POST /api/courses/:courseId/assessments
 * The instructor supplies the title, every question, its options and the correct answer.
 * The assessment is stored in MongoDB; nothing is hard-coded.
 */
const createCourseAssessment = async (req, res) => {
  try {
    const { courseId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(courseId)) return res.status(404).json({ message: 'Course not found' });
    const course = await Course.findById(courseId).select('instructor');
    if (!course) return res.status(404).json({ message: 'Course not found' });
    if (req.user.role === 'instructor' && String(course.instructor) !== String(req.user._id)) {
      return res.status(403).json({ message: 'You can only add assessments to your own courses' });
    }

    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    if (!title) return res.status(400).json({ message: 'Assessment title is required' });
    const passingScore = parsePassingScore(req.body?.passingScore);
    if (passingScore === null) return res.status(400).json({ message: 'Passing score must be between 1 and 100' });
    const problem = validateQuestions(req.body?.questions);
    if (problem) return res.status(400).json({ message: problem });

    let video = null;
    if (req.body?.videoId) {
      if (!mongoose.Types.ObjectId.isValid(req.body.videoId)) return res.status(400).json({ message: 'Lecture not found in this course' });
      video = await Video.findOne({ _id: req.body.videoId, course: courseId }).select('_id order');
      if (!video) return res.status(400).json({ message: 'Lecture not found in this course' });
    }

    const questions = normaliseQuestions(req.body.questions);
    const existing = video ? await Assessment.findOne({ video: video._id }) : null;
    if (existing) {
      existing.title = title;
      existing.passingScore = passingScore;
      existing.questions = questions;
      existing.source = 'instructor';
      await existing.save();
      return res.json({ message: 'Assessment updated', _id: String(existing._id), questionCount: questions.length });
    }

    const last = await Assessment.findOne({ course: courseId }).sort({ order: -1 }).select('order').lean();
    const created = await Assessment.create({
      course: courseId,
      video: video ? video._id : undefined,
      lectureNumber: video ? (video.order ?? 0) + 1 : undefined,
      order: video ? video.order ?? 0 : (last?.order ?? -1) + 1,
      title,
      passingScore,
      questions,
      source: 'instructor',
    });
    return res.status(201).json({ message: 'Assessment created', _id: String(created._id), questionCount: questions.length });
  } catch (error) {
    if (error?.code === 11000) return res.status(409).json({ message: 'This lecture already has an assessment' });
    return res.status(500).json({ message: error.message || 'Server error' });
  }
};

/**
 * GET /api/assessments/:id
 * Learner view: questions without answer keys, plus this learner's best result.
 */
const getAssessment = async (req, res) => {
  try {
    const loaded = await loadForLearner(req);
    if (loaded.status) return res.status(loaded.status).json({ message: loaded.message });
    const { assessment } = loaded;
    const attempts = await AssessmentAttempt.find({ learner: req.user._id, assessment: assessment._id })
      .sort({ submittedAt: -1 })
      .lean();
    const best = attempts.reduce((acc, row) => (!acc || row.percentage > acc.percentage ? row : acc), null);
    return res.json({
      _id: String(assessment._id),
      courseId: String(assessment.course),
      videoId: assessment.video ? String(assessment.video) : null,
      lectureNumber: assessment.lectureNumber ?? null,
      title: assessment.title || 'Assessment',
      passingScore: assessment.passingScore,
      questions: assessment.questions
        .slice()
        .sort((a, b) => a.order - b.order)
        .map((question) => ({ order: question.order, prompt: question.prompt, options: question.options })),
      attemptCount: attempts.length,
      bestScore: best ? best.score : null,
      bestPercentage: best ? best.percentage : null,
      passed: best ? best.passed : false,
      lastSubmittedAt: attempts[0] ? attempts[0].submittedAt : null,
    });
  } catch (error) { return res.status(500).json({ message: error.message || 'Server error' }); }
};

/**
 * POST /api/assessments/:id/attempts
 * Scores a submission on the server. The client never supplies a score.
 * The response includes each question's correct option so the learner can review answers.
 */
const submitAttempt = async (req, res) => {
  try {
    const loaded = await loadForLearner(req);
    if (loaded.status) return res.status(loaded.status).json({ message: loaded.message });
    const { assessment } = loaded;

    const answers = req.body?.answers;
    if (!Array.isArray(answers)) return res.status(400).json({ message: 'Answers must be a list' });

    const questions = assessment.questions.slice().sort((a, b) => a.order - b.order);
    if (answers.length !== questions.length) return res.status(400).json({ message: `Answer all ${questions.length} questions before submitting` });

    const byOrder = new Map();
    for (const answer of answers) {
      const order = Number(answer?.order);
      const selectedIndex = Number(answer?.selectedIndex);
      if (!Number.isInteger(order) || !Number.isInteger(selectedIndex) || selectedIndex < 0 || selectedIndex >= (questions.find((row) => row.order === order)?.options.length ?? 4)) {
        return res.status(400).json({ message: 'Every answer needs a question number and a valid option' });
      }
      if (byOrder.has(order)) return res.status(400).json({ message: `Question ${order} was answered twice` });
      byOrder.set(order, selectedIndex);
    }
    if (questions.some((question) => !byOrder.has(question.order))) return res.status(400).json({ message: `Answer all ${questions.length} questions before submitting` });

    const graded = questions.map((question) => {
      const selectedIndex = byOrder.get(question.order);
      return {
        order: question.order,
        selectedIndex,
        correctIndex: question.correctIndex,
        correct: selectedIndex === question.correctIndex,
      };
    });
    const score = graded.filter((row) => row.correct).length;
    const total = questions.length;
    const percentage = Math.round((score / total) * 100);

    const saved = await AssessmentAttempt.create({
      learner: req.user._id,
      course: assessment.course,
      video: assessment.video || undefined,
      assessment: assessment._id,
      answers: graded.map(({ order, selectedIndex, correct }) => ({ order, selectedIndex, correct })),
      score,
      total,
      percentage,
      passed: percentage >= assessment.passingScore,
      submittedAt: new Date(),
    });

    const previousBest = await AssessmentAttempt.findOne({ learner: req.user._id, assessment: assessment._id, _id: { $ne: saved._id } })
      .sort({ percentage: -1 })
      .select('percentage')
      .lean();

    return res.status(201).json({
      attempt: summariseAttempt(saved),
      results: graded.map((row) => ({
        order: row.order,
        selectedIndex: row.selectedIndex,
        correctIndex: row.correctIndex,
        correct: row.correct,
      })),
      bestPercentage: Math.max(percentage, previousBest ? previousBest.percentage : 0),
      attemptCount: await AssessmentAttempt.countDocuments({ learner: req.user._id, assessment: assessment._id }),
    });
  } catch (error) { return res.status(500).json({ message: error.message || 'Server error' }); }
};

/**
 * GET /api/assessments/:id/attempts
 */
const getMyAttempts = async (req, res) => {
  try {
    const loaded = await loadForLearner(req);
    if (loaded.status) return res.status(loaded.status).json({ message: loaded.message });
    const rows = await AssessmentAttempt.find({ learner: req.user._id, assessment: loaded.assessment._id })
      .sort({ submittedAt: -1 })
      .select('score total percentage passed submittedAt')
      .lean();
    return res.json(rows.map((row) => ({ ...row, _id: String(row._id) })));
  } catch (error) { return res.status(500).json({ message: error.message || 'Server error' }); }
};

/**
 * GET /api/assessments/:id/manage
 * The full assessment, including answer keys, for its instructor or an admin.
 */
const getManagedAssessment = async (req, res) => {
  try {
    const loaded = await loadForAuthor(req);
    if (loaded.status) return res.status(loaded.status).json({ message: loaded.message });
    const { assessment } = loaded;
    return res.json({
      _id: String(assessment._id),
      courseId: String(assessment.course),
      videoId: assessment.video ? String(assessment.video) : null,
      lectureNumber: assessment.lectureNumber ?? null,
      title: assessment.title || '',
      passingScore: assessment.passingScore,
      questions: assessment.questions
        .slice()
        .sort((a, b) => a.order - b.order)
        .map((question) => ({
          order: question.order,
          prompt: question.prompt,
          options: question.options,
          correctIndex: question.correctIndex,
        })),
    });
  } catch (error) { return res.status(500).json({ message: error.message || 'Server error' }); }
};

/**
 * PUT /api/assessments/:id
 */
const updateAssessment = async (req, res) => {
  try {
    const loaded = await loadForAuthor(req);
    if (loaded.status) return res.status(loaded.status).json({ message: loaded.message });
    const { assessment } = loaded;

    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    if (!title) return res.status(400).json({ message: 'Assessment title is required' });
    const passingScore = parsePassingScore(req.body?.passingScore);
    if (passingScore === null) return res.status(400).json({ message: 'Passing score must be between 1 and 100' });
    const problem = validateQuestions(req.body?.questions);
    if (problem) return res.status(400).json({ message: problem });

    if (Object.prototype.hasOwnProperty.call(req.body || {}, 'videoId')) {
      if (req.body.videoId === null || req.body.videoId === '') {
        assessment.video = undefined;
        assessment.lectureNumber = undefined;
      } else {
        if (!mongoose.Types.ObjectId.isValid(req.body.videoId)) return res.status(400).json({ message: 'Lecture not found in this course' });
        const video = await Video.findOne({ _id: req.body.videoId, course: assessment.course }).select('_id order');
        if (!video) return res.status(400).json({ message: 'Lecture not found in this course' });
        assessment.video = video._id;
        assessment.lectureNumber = (video.order ?? 0) + 1;
      }
    }

    assessment.title = title;
    assessment.passingScore = passingScore;
    assessment.questions = normaliseQuestions(req.body.questions);
    assessment.source = 'instructor';
    await assessment.save();
    return res.json({ message: 'Assessment updated', _id: String(assessment._id), questionCount: assessment.questions.length });
  } catch (error) {
    if (error?.code === 11000) return res.status(409).json({ message: 'This lecture already has an assessment' });
    return res.status(500).json({ message: error.message || 'Server error' });
  }
};

/**
 * DELETE /api/assessments/:id
 */
const deleteAssessment = async (req, res) => {
  try {
    const loaded = await loadForAuthor(req);
    if (loaded.status) return res.status(loaded.status).json({ message: loaded.message });
    await AssessmentAttempt.deleteMany({ assessment: loaded.assessment._id });
    await loaded.assessment.deleteOne();
    return res.json({ message: 'Assessment removed' });
  } catch (error) { return res.status(500).json({ message: error.message || 'Server error' }); }
};

module.exports = {
  listCourseAssessments,
  createCourseAssessment,
  getAssessment,
  submitAttempt,
  getMyAttempts,
  getManagedAssessment,
  updateAssessment,
  deleteAssessment,
};
