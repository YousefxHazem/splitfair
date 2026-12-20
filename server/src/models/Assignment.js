'use strict';
const mongoose = require('mongoose');

// One record per diner per item. A dish shared by three people has three
// assignments, each with a share fraction of 1/3.
const assignmentSchema = new mongoose.Schema({
  bill: { type: mongoose.Schema.Types.ObjectId, ref: 'Bill', required: true, index: true },
  item: { type: mongoose.Schema.Types.ObjectId, ref: 'Item', required: true, index: true },
  dinerName: { type: String, required: true, trim: true },
  shareFraction: { type: Number, required: true, min: 0, max: 1 },
  amount: { type: Number, required: true, min: 0, validate: Number.isInteger },
}, { versionKey: false });
assignmentSchema.index({ item: 1, dinerName: 1 }, { unique: true });

module.exports = mongoose.model('Assignment', assignmentSchema);
