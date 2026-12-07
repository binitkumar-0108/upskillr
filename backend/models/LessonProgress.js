const mongoose = require('mongoose');

const lessonProgressSchema = new mongoose.Schema({
  learner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  course: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', required: true },
  video: { type: mongoose.Schema.Types.ObjectId, ref: 'Video', required: true },
  completedAt: { type: Date, default: Date.now },
}, { timestamps: true });

lessonProgressSchema.index({ learner: 1, course: 1, video: 1 }, { unique: true });
module.exports = mongoose.model('LessonProgress', lessonProgressSchema);
