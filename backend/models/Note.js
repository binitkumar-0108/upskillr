const mongoose = require('mongoose');

const noteSchema = new mongoose.Schema(
  {
    course: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', required: true },
    title: { type: String, required: true, trim: true },
    content: { type: String, trim: true, default: '' },
    order: { type: Number, default: 0 },
    attachment: { type: mongoose.Schema.Types.ObjectId, ref: 'Document', default: null },
    addedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

noteSchema.index({ course: 1, order: 1 });

module.exports = mongoose.model('Note', noteSchema);
