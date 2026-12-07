const mongoose = require('mongoose');

const setupStateSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  completedAt: { type: Date, default: Date.now },
}, { timestamps: true });

module.exports = mongoose.model('SetupState', setupStateSchema);
