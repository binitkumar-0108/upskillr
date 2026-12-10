const mongoose = require('mongoose');

const attemptSchema = new mongoose.Schema(
  {
    learner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    course: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', required: true },
    // Set only when the assessment belongs to a lecture.
    video: { type: mongoose.Schema.Types.ObjectId, ref: 'Video' },
    assessment: { type: mongoose.Schema.Types.ObjectId, ref: 'Assessment', required: true },
    answers: [{
      order: { type: Number, required: true },
      selectedIndex: { type: Number, min: 0, max: 3, default: null },
      correct: { type: Boolean, default: false },
      _id: false,
    }],
    score: { type: Number, required: true, min: 0 },
    total: { type: Number, required: true, min: 1 },
    percentage: { type: Number, required: true, min: 0, max: 100 },
    passed: { type: Boolean, default: false },
    submittedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

attemptSchema.index({ learner: 1, assessment: 1, submittedAt: -1 });
attemptSchema.index({ learner: 1, course: 1 });

module.exports = mongoose.model('AssessmentAttempt', attemptSchema);
