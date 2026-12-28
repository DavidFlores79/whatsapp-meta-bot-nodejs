const mongoose = require('mongoose');

// One document per customer and period, for example "5210000000000:day:2026-01-31"
const aiUsageSchema = new mongoose.Schema({
  _id: String,
  count: { type: Number, default: 0 },
  expiresAt: { type: Date, required: true }
});

// MongoDB deletes each document once its date has passed
aiUsageSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model('AIUsage', aiUsageSchema);
