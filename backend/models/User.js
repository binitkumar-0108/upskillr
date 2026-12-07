const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    password: {
      type: String,
      required: true,
    },
    role: {
      type: String,
      enum: ['instructor', 'learner', 'admin', 'superAdmin'],
      default: 'learner',
    },
    verificationStatus: {
      type: String,
      enum: ['pending', 'verified', 'unverified'],
      default: function () { return this.role === 'instructor' ? 'pending' : undefined; },
    },
    verificationHistory: [{
      status: { type: String, enum: ['pending', 'verified', 'unverified'], required: true },
      changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
      changedAt: { type: Date, default: Date.now },
      note: { type: String, trim: true, maxlength: 500 },
    }],
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

userSchema.pre('save', function () {
  if (this.isNew && this.role === 'instructor') {
    this.verificationStatus = 'pending';
    this.verificationHistory.push({ status: 'pending', changedBy: this._id, note: 'Initial instructor registration' });
  }
});

module.exports = mongoose.model('User', userSchema);
