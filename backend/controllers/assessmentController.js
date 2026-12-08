const mongoose = require('mongoose');
const Assessment = require('../models/Assessment');
const AssessmentAttempt = require('../models/AssessmentAttempt');
const Video = require('../models/Video');
const Course = require('../models/Course');
const Enrollment = require('../models/Enrollment');
const { getLectureAccess } = require('../utils/lectureAccess');

/**
 * Loads a video + its assessment for a learner that is enrolled in the course.
 * Correct answers are never selected here, so they cannot reach the client.
 */
const loadForLearner = async (req) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) return { status: 404, message: 'Video not found' };
  const video = await Video.findById(id).select('_id course title');
  if (!video) return { status: 404, message: 'Video not found' };
  if (!await Enrollment.exists({ learner: req.user._id, course: video.course })) {
    return { status: 403, message: 'Enroll in this course to access its assessments' };
  }
  const access = await getLectureAccess(video, req.user._id);
  if (!access.videoUnlocked) return { status: 403, message: 'Finish the previous lecture to unlock this one' };
  if (!access.assessmentUnlocked) return { status: 403, message: 'Watch this lecture video before starting its assessment' };
  // The answer key is excluded by default; the handlers below map only safe fields to the client.
  const assessment = await Assessment.findOne({ video: video._id }).select('+questions.correctIndex');
  if (!assessment) return { status: 404, message: 'This lecture has no assessment' };
  return { video, assessment };
};

const summariseAttempt = (attempt) => ({
  score: attempt.score,
  total: attempt.total,
  percentage: attempt.percentage,
  passed: attempt.passed,
  submittedAt: attempt.submittedAt,
});

/**
 * GET /api/videos/:id/assessment
 * Returns the questions without answer keys, plus this learner's best result.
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
      videoId: String(assessment.video),
      lectureNumber: assessment.lectureNumber,
      title: assessment.title,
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
 * POST /api/videos/:id/assessment/attempts
 * Scores a submission on the server. The client never supplies a score.
 * The response includes each question's correct option so the learner can review
 * their answers after submitting.
 */
const submitAttempt = async (req, res) => {
  try {
    const loaded = await loadForLearner(req);
    if (loaded.status) return res.status(loaded.status).json({ message: loaded.message });
    const { assessment, video } = loaded;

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
      course: video.course,
      video: video._id,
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
 * GET /api/videos/:id/assessment/attempts
 * This learner's attempts, newest first.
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
 * Instructor authoring: loads the video and checks the caller owns its course.
 */
const loadForAuthor = async (req) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) return { status: 404, message: 'Video not found' };
  const video = await Video.findById(id).select('_id course title order');
  if (!video) return { status: 404, message: 'Video not found' };
  const course = await Course.findById(video.course).select('instructor');
  if (!course) return { status: 404, message: 'Course not found' };
  const allowed = ['admin', 'superAdmin'].includes(req.user.role)
    || (req.user.role === 'instructor' && String(course.instructor) === String(req.user._id));
  if (!allowed) return { status: 403, message: 'You can only manage assessments for your own courses' };
  return { video };
};

/**
 * GET /api/videos/:id/assessment/manage
 * The full assessment, including answer keys, for its instructor or an admin.
 */
const getManagedAssessment = async (req, res) => {
  try {
    const loaded = await loadForAuthor(req);
    if (loaded.status) return res.status(loaded.status).json({ message: loaded.message });
    const assessment = await Assessment.findOne({ video: loaded.video._id }).select('+questions.correctIndex');
    if (!assessment) return res.status(404).json({ message: 'This lecture has no assessment yet' });
    return res.json({
      _id: String(assessment._id),
      videoId: String(assessment.video),
      lectureNumber: assessment.lectureNumber,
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

/**
 * PUT /api/videos/:id/assessment
 * Creates or replaces a lecture's assessment. The instructor supplies every question,
 * its options and the correct answer; nothing is hard-coded.
 */
const upsertAssessment = async (req, res) => {
  try {
    const loaded = await loadForAuthor(req);
    if (loaded.status) return res.status(loaded.status).json({ message: loaded.message });
    const { video } = loaded;

    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const passingScore = req.body?.passingScore === undefined || req.body?.passingScore === ''
      ? 60
      : Number(req.body.passingScore);
    if (!Number.isFinite(passingScore) || passingScore < 1 || passingScore > 100) {
      return res.status(400).json({ message: 'Passing score must be between 1 and 100' });
    }

    const problem = validateQuestions(req.body?.questions);
    if (problem) return res.status(400).json({ message: problem });

    const questions = req.body.questions.map((question, index) => ({
      order: index + 1,
      prompt: question.prompt.trim(),
      options: question.options.map((option) => option.trim()),
      correctIndex: question.correctIndex,
    }));

    const existing = await Assessment.findOne({ video: video._id }).select('+questions.correctIndex');
    if (existing) {
      existing.title = title;
      existing.passingScore = passingScore;
      existing.questions = questions;
      existing.source = 'instructor';
      await existing.save();
      return res.json({ message: 'Assessment updated', _id: String(existing._id), questionCount: questions.length });
    }

    const created = await Assessment.create({
      course: video.course,
      video: video._id,
      lectureNumber: (video.order ?? 0) + 1,
      title,
      passingScore,
      questions,
      source: 'instructor',
    });
    return res.status(201).json({ message: 'Assessment created', _id: String(created._id), questionCount: questions.length });
  } catch (error) {
    if (error?.code === 11000) return res.status(409).json({ message: 'Another lecture already uses this assessment position' });
    return res.status(500).json({ message: error.message || 'Server error' });
  }
};

/**
 * DELETE /api/videos/:id/assessment
 */
const deleteAssessment = async (req, res) => {
  try {
    const loaded = await loadForAuthor(req);
    if (loaded.status) return res.status(loaded.status).json({ message: loaded.message });
    const assessment = await Assessment.findOneAndDelete({ video: loaded.video._id });
    if (!assessment) return res.status(404).json({ message: 'This lecture has no assessment' });
    await AssessmentAttempt.deleteMany({ assessment: assessment._id });
    return res.json({ message: 'Assessment removed' });
  } catch (error) { return res.status(500).json({ message: error.message || 'Server error' }); }
};

module.exports = {
  getAssessment,
  submitAttempt,
  getMyAttempts,
  getManagedAssessment,
  upsertAssessment,
  deleteAssessment,
};
