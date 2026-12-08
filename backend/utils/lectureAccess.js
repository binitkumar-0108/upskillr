const Video = require('../models/Video');
const Assessment = require('../models/Assessment');
const LessonProgress = require('../models/LessonProgress');
const AssessmentAttempt = require('../models/AssessmentAttempt');

/**
 * Sequential unlock state for every lecture in a course.
 *
 * Rules:
 *  - the first lecture's video is always open;
 *  - a lecture's assessment opens once that lecture's video is marked complete;
 *  - the next lecture opens only once the current one is finished: video complete and,
 *    when the lecture has an assessment, that assessment passed.
 *
 * A lecture the learner already completed stays open so existing progress never regresses.
 */
const buildLectureAccess = async (courseId, learnerId) => {
  const [videos, assessments] = await Promise.all([
    Video.find({ course: courseId }).select('_id order').sort({ order: 1 }).lean(),
    Assessment.find({ course: courseId }).select('video passingScore').lean(),
  ]);

  const assessmentByVideo = new Map(assessments.map((row) => [String(row.video), row]));
  const passingScoreByAssessment = new Map(assessments.map((row) => [String(row._id), row.passingScore ?? 60]));

  const completedVideos = new Set();
  const passedAssessments = new Set();
  if (learnerId) {
    const [progressRows, attemptRows] = await Promise.all([
      LessonProgress.find({ learner: learnerId, course: courseId }).select('video').lean(),
      AssessmentAttempt.find({ learner: learnerId, course: courseId }).select('assessment percentage').lean(),
    ]);
    progressRows.forEach((row) => completedVideos.add(String(row.video)));
    for (const row of attemptRows) {
      const threshold = passingScoreByAssessment.get(String(row.assessment));
      if (threshold !== undefined && row.percentage >= threshold) passedAssessments.add(String(row.assessment));
    }
  }

  const access = new Map();
  let previousFinished = true;
  videos.forEach((video, index) => {
    const assessment = assessmentByVideo.get(String(video._id));
    const videoCompleted = completedVideos.has(String(video._id));
    const videoUnlocked = index === 0 || previousFinished || videoCompleted;
    const assessmentPassed = Boolean(assessment) && passedAssessments.has(String(assessment._id));
    access.set(String(video._id), {
      hasAssessment: Boolean(assessment),
      videoUnlocked,
      videoCompleted,
      assessmentUnlocked: videoUnlocked && (videoCompleted || assessmentPassed),
      assessmentPassed,
    });
    previousFinished = videoUnlocked && videoCompleted && (!assessment || assessmentPassed);
  });
  return access;
};

const getLectureAccess = async (video, learnerId) => {
  const access = await buildLectureAccess(video.course, learnerId);
  return access.get(String(video._id)) || {
    hasAssessment: false,
    videoUnlocked: false,
    videoCompleted: false,
    assessmentUnlocked: false,
    assessmentPassed: false,
  };
};

module.exports = { buildLectureAccess, getLectureAccess };
