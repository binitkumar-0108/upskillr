const mongoose = require('mongoose');

const courseRatingSchema = new mongoose.Schema({
  learner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  course: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', required: true },
  rating: { type: Number, required: true, min: 1, max: 5 },
  review: { type: String, trim: true, maxlength: 1500, default: '' },
}, { timestamps: true });

courseRatingSchema.index({ learner: 1, course: 1 }, { unique: true });
module.exports = mongoose.model('CourseRating', courseRatingSchema);
