const mongoose = require('mongoose');

const DOCUMENT_CATEGORIES = ['course_material', 'brochure', 'guide', 'information', 'other'];

const documentSchema = new mongoose.Schema(
  {
    course: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Course',
      default: null,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
    },
    category: {
      type: String,
      enum: DOCUMENT_CATEGORIES,
      default: 'course_material',
    },
    originalName: {
      type: String,
      required: true,
      trim: true,
    },
    fileName: {
      type: String,
      required: true,
      unique: true,
    },
    // Older uploads only have a local fileName.
    gridFsId: { type: mongoose.Schema.Types.ObjectId },
    mimeType: {
      type: String,
      required: true,
    },
    extension: {
      type: String,
      enum: ['pdf', 'docx'],
      required: true,
    },
    size: {
      type: Number,
      required: true,
      min: 1,
    },
    order: {
      type: Number,
      default: 0,
    },
    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    uploadedByRole: {
      type: String,
      enum: ['instructor', 'admin', 'superAdmin'],
      required: true,
    },
  },
  { timestamps: true }
);

documentSchema.index({ course: 1, order: 1, createdAt: -1 });
documentSchema.index({ category: 1, createdAt: -1 });

module.exports = mongoose.model('Document', documentSchema);
module.exports.DOCUMENT_CATEGORIES = DOCUMENT_CATEGORIES;
