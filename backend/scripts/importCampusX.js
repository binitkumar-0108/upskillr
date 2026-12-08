/**
 * Imports the CampusX "100 Days of Machine Learning" catalogue into an existing course.
 *
 *   node backend/scripts/importCampusX.js            # dry run (default, writes nothing)
 *   node backend/scripts/importCampusX.js --dry-run  # same as above, explicit
 *   node backend/scripts/importCampusX.js --apply    # writes the plan
 *
 * Guarantees:
 *  - Idempotent: videos are matched by { course, order }, assessments by { video }.
 *  - Never deletes or rewrites LessonProgress, Enrollment, VideoView or CourseRating.
 *  - Never renames the existing "AIML LEC 1" video; it only gains a subtitle.
 *  - Reports anything it does not own instead of guessing.
 */

require('dotenv').config();
const mongoose = require('mongoose');
const Course = require('../models/Course');
const Video = require('../models/Video');
const Assessment = require('../models/Assessment');
const LessonProgress = require('../models/LessonProgress');
const Enrollment = require('../models/Enrollment');
const VideoView = require('../models/VideoView');
const CourseRating = require('../models/CourseRating');
const { lectures, courseTitle } = require('../data/campusx100DaysML');
const { getThumbnailUrl } = require('../utils/youtube');

const APPLY = process.argv.includes('--apply');
const LEGACY_TITLE = /^aiml lec 1$/i;
const LEGACY_YOUTUBE_ID = 'ZftI2fEz0Fw';

const sameQuestions = (left, right) => JSON.stringify(left) === JSON.stringify(right);

const normaliseQuestions = (questions) => questions.map((question) => ({
  order: question.order,
  prompt: question.prompt,
  options: question.options,
  correctIndex: question.correctIndex,
}));

function validatePlan() {
  const problems = [];
  if (lectures.length !== 134) problems.push(`expected 134 lectures, found ${lectures.length}`);
  const ids = new Set();
  const orders = new Set();
  for (const lecture of lectures) {
    if (orders.has(lecture.order)) problems.push(`duplicate order ${lecture.order}`);
    orders.add(lecture.order);
    if (lecture.youtubeId) {
      if (ids.has(lecture.youtubeId)) problems.push(`duplicate youtubeId ${lecture.youtubeId} (#${lecture.n})`);
      ids.add(lecture.youtubeId);
    }
    if (lecture.questions.length && lecture.questions.length !== 5) problems.push(`#${lecture.n} has ${lecture.questions.length} questions`);
    for (const question of lecture.questions) {
      if (!Array.isArray(question.options) || question.options.length !== 4) problems.push(`#${lecture.n} q${question.order} needs four options`);
      if (!(question.correctIndex >= 0 && question.correctIndex <= 3)) problems.push(`#${lecture.n} q${question.order} has no valid answer key`);
    }
    if (lecture.questions.length && !['pdf', 'authored'].includes(lecture.source)) problems.push(`#${lecture.n} has questions but no recognised source`);
    if (!lecture.questions.length && lecture.source !== 'playlist') problems.push(`#${lecture.n} has no questions but is marked as question-sourced`);
  }
  return problems;
}

async function run() {
  const problems = validatePlan();
  if (problems.length) {
    console.error('Refusing to run, the catalogue is invalid:');
    problems.forEach((problem) => console.error(`  - ${problem}`));
    process.exitCode = 1;
    return;
  }

  await mongoose.connect(process.env.MONGO_URI);
  const course = await Course.findOne({ title: new RegExp(`^${courseTitle}$`, 'i') });
  if (!course) throw new Error(`Course "${courseTitle}" not found`);

  const existingVideos = await Video.find({ course: course._id }).sort({ order: 1 });
  const existingAssessments = await Assessment.find({ course: course._id }).select('+questions.correctIndex');
  const assessmentByVideo = new Map(existingAssessments.map((row) => [String(row.video), row]));

  const legacy = existingVideos.find((video) => LEGACY_TITLE.test(video.title.trim()))
    || existingVideos.find((video) => video.youtubeId === LEGACY_YOUTUBE_ID)
    || existingVideos.find((video) => video.order === 0);

  const claimed = new Set();
  if (legacy) claimed.add(String(legacy._id));

  const videoActions = [];
  const assessmentActions = [];

  for (const lecture of lectures) {
    let video = null;
    if (lecture.n === 1 && legacy) video = legacy;
    if (!video) {
      video = existingVideos.find((row) => row.order === lecture.order && !claimed.has(String(row._id)))
        || existingVideos.find((row) => row.youtubeId && row.youtubeId === lecture.youtubeId && !claimed.has(String(row._id)))
        || null;
    }
    if (video) claimed.add(String(video._id));

    const thumbnail = getThumbnailUrl(lecture.youtubeId);
    const preserveTitle = lecture.n === 1 && video && LEGACY_TITLE.test(video.title.trim());
    const desired = {
      title: preserveTitle ? video.title : lecture.title,
      subtitle: lecture.subtitle || undefined,
      youtubeId: lecture.n === 1 && video && video.youtubeId ? video.youtubeId : lecture.youtubeId,
      thumbnail: lecture.youtubeId ? thumbnail : undefined,
      duration: lecture.duration || undefined,
      order: lecture.order,
    };

    if (!video) {
      videoActions.push({ kind: 'create', lecture, desired });
    } else {
      const changes = {};
      for (const [key, value] of Object.entries(desired)) {
        const current = video[key] === undefined ? undefined : video[key];
        const next = value === null ? undefined : value;
        if (key === 'subtitle') {
          if ((current || null) !== (next || null)) changes[key] = next;
          continue;
        }
        if (key === 'title' && preserveTitle) continue;
        if ((current || null) !== (next || null)) changes[key] = next;
      }
      videoActions.push({ kind: Object.keys(changes).length ? 'update' : 'unchanged', lecture, video, changes });
    }

    if (lecture.questions.length) {
      const payload = {
        lectureNumber: lecture.n,
        title: lecture.playlistTitle || lecture.title,
        questions: normaliseQuestions(lecture.questions),
        passingScore: 60,
        source: lecture.source === 'authored'
          ? 'UpSkillr authored from the lecture topic'
          : 'CampusX 100 Days of Machine Learning (PDF)',
      };
      const existing = video ? assessmentByVideo.get(String(video._id)) : null;
      if (!existing) {
        assessmentActions.push({ kind: 'create', lecture, payload });
      } else {
        const changes = {};
        if (existing.lectureNumber !== payload.lectureNumber) changes.lectureNumber = payload.lectureNumber;
        if ((existing.title || '') !== payload.title) changes.title = payload.title;
        if ((existing.source || '') !== payload.source) changes.source = payload.source;
        if (existing.passingScore !== payload.passingScore) changes.passingScore = payload.passingScore;
        const currentQuestions = existing.questions
          .slice()
          .sort((a, b) => a.order - b.order)
          .map((question) => ({ order: question.order, prompt: question.prompt, options: question.options, correctIndex: question.correctIndex }));
        if (!sameQuestions(currentQuestions, payload.questions)) changes.questions = payload.questions;
        assessmentActions.push({ kind: Object.keys(changes).length ? 'update' : 'unchanged', lecture, existing, changes });
      }
    }
  }

  const planOrders = new Set(lectures.map((lecture) => lecture.order));
  const orphanVideos = existingVideos.filter((video) => !claimed.has(String(video._id)) && !planOrders.has(video.order));

  const count = (actions, kind) => actions.filter((action) => action.kind === kind).length;

  console.log(`\nCourse: ${course.title} (${course._id})`);
  console.log(`Mode: ${APPLY ? 'APPLY (writes to MongoDB)' : 'DRY RUN (no writes)'}`);
  console.log(`Catalogue: ${lectures.length} lectures, ${lectures.filter((lecture) => lecture.questions.length).length} with assessments, ${lectures.reduce((sum, lecture) => sum + lecture.questions.length, 0)} questions`);
  console.log(`Videos:   ${count(videoActions, 'create')} create, ${count(videoActions, 'update')} update, ${count(videoActions, 'unchanged')} unchanged`);
  console.log(`Assessments: ${count(assessmentActions, 'create')} create, ${count(assessmentActions, 'update')} update, ${count(assessmentActions, 'unchanged')} unchanged`);

  if (legacy) {
    console.log(`\nExisting lecture preserved: "${legacy.title}" (_id ${legacy._id}, order ${legacy.order}, youtubeId ${legacy.youtubeId || '(none)'})`);
    console.log(`  subtitle  -> ${lectures[0].subtitle}`);
    console.log('  title, _id, youtubeId, enrollments, views and progress are left untouched');
  }

  if (orphanVideos.length) {
    console.log('\nExisting videos not part of this catalogue (left untouched):');
    orphanVideos.forEach((video) => console.log(`  - ${video.title} (order ${video.order}, _id ${video._id})`));
  }

  console.log('\nPlanned changes:');
  for (const action of videoActions) {
    const lecture = action.lecture;
    const label = `${String(lecture.n).padStart(3, ' ')}. ${lecture.title}`;
    if (action.kind === 'unchanged') continue;
    const detail = action.kind === 'create'
      ? `new video${lecture.youtubeId ? '' : ' (no video link)'}${lecture.questions.length ? '' : ', video-only'}`
      : Object.entries(action.changes).map(([key, value]) => `${key}=${key === 'youtubeId' ? value || '""' : JSON.stringify(value)}`).join(', ');
    console.log(`  [video ${action.kind}] ${label} :: ${detail}`);
  }
  for (const action of assessmentActions) {
    if (action.kind === 'unchanged') continue;
    console.log(`  [assessment ${action.kind}] ${String(action.lecture.n).padStart(3, ' ')}. ${action.lecture.title} :: ${action.lecture.questions.length} questions`);
  }
  if (count(videoActions, 'create') + count(videoActions, 'update') + count(assessmentActions, 'create') + count(assessmentActions, 'update') === 0) {
    console.log('  (nothing to change - database already matches the catalogue)');
  }

  const learnerData = {
    lessonProgress: await LessonProgress.countDocuments({ course: course._id }),
    enrollments: await Enrollment.countDocuments({ course: course._id }),
    videoViews: await VideoView.countDocuments({ course: course._id }),
    ratings: await CourseRating.countDocuments({ course: course._id }),
  };
  console.log(`\nLearner data that this script will not modify: ${neverTouched(learnerData)}`);

  if (!APPLY) {
    console.log('\nDry run complete. Nothing was written. Re-run with --apply to import.');
    return;
  }

  let created = 0, updated = 0;
  const videoIdByLecture = new Map();
  for (const action of videoActions) {
    if (action.kind === 'create') {
      const createdVideo = await Video.create({
        course: course._id,
        title: action.desired.title,
        subtitle: action.desired.subtitle,
        youtubeId: action.desired.youtubeId || '',
        thumbnail: action.desired.thumbnail,
        duration: action.desired.duration,
        order: action.desired.order,
        addedBy: course.instructor,
      });
      action.video = createdVideo;
      videoIdByLecture.set(action.lecture.n, createdVideo._id);
      created += 1;
    } else if (action.kind === 'update') {
      await Video.updateOne({ _id: action.video._id }, { $set: action.changes });
      videoIdByLecture.set(action.lecture.n, action.video._id);
      updated += 1;
    } else if (action.kind === 'unchanged') {
      videoIdByLecture.set(action.lecture.n, action.video._id);
    }
  }

  let assessmentsCreated = 0, assessmentsUpdated = 0;
  for (const action of assessmentActions) {
    if (action.kind === 'create') {
      await Assessment.create({ course: course._id, video: videoIdByLecture.get(action.lecture.n), ...action.payload });
      assessmentsCreated += 1;
    } else if (action.kind === 'update') {
      await Assessment.updateOne({ _id: action.existing._id }, { $set: action.changes });
      assessmentsUpdated += 1;
    }
  }

  console.log(`\nApplied: ${created} videos created, ${updated} videos updated, ${assessmentsCreated} assessments created, ${assessmentsUpdated} assessments updated.`);
}

function neverTouched(data) {
  return Object.entries(data).map(([key, value]) => `${value} ${key}`).join(', ');
}

run()
  .catch((error) => { console.error(error.message || error); process.exitCode = 1; })
  .finally(async () => { await mongoose.connection.close(); });
