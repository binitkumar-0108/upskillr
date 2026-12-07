const mongoose = require('mongoose');

const videoViewSchema = new mongoose.Schema({
  learner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  course: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', required: true },
  video: { type: mongoose.Schema.Types.ObjectId, ref: 'Video', required: true },
  firstViewedAt: { type: Date, default: Date.now },
  lastViewedAt: { type: Date, default: Date.now },
  views: { type: Number, default: 1 },
}, { timestamps: true });

videoViewSchema.index({ learner: 1, video: 1 }, { unique: true });
module.exports = mongoose.model('VideoView', videoViewSchema);
