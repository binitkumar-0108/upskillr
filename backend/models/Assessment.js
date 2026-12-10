const mongoose = require('mongoose');

const questionSchema = new mongoose.Schema({
  order: { type: Number, required: true },
  prompt: { type: String, required: true, trim: true },
  options: {
    type: [String],
    required: true,
    validate: [(value) => Array.isArray(value) && value.length === 4, 'Each question needs exactly four options'],
  },
  correctIndex: { type: Number, required: true, min: 0, max: 3, select: false },
}, { _id: false });

const assessmentSchema = new mongoose.Schema(
  {
    course: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', required: true },
    // Optional: an assessment can belong to a lecture, or stand on its own in the course.
    video: { type: mongoose.Schema.Types.ObjectId, ref: 'Video' },
    lectureNumber: { type: Number },
    order: { type: Number, default: 0 },
    title: { type: String, trim: true },
    questions: { type: [questionSchema], required: true },
    passingScore: { type: Number, default: 60, min: 1, max: 100 },
    source: { type: String, trim: true },
  },
  { timestamps: true }
);

// One assessment per lecture, and any number of course-level assessments (no video).
assessmentSchema.index({ video: 1 }, { unique: true, partialFilterExpression: { video: { $type: 'objectId' } } });
assessmentSchema.index({ course: 1, order: 1 });

module.exports = mongoose.model('Assessment', assessmentSchema);
