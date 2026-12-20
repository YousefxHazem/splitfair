'use strict';
const mongoose = require('mongoose');

// One line of the receipt. Prices are whole fils.
const itemSchema = new mongoose.Schema({
  bill: { type: mongoose.Schema.Types.ObjectId, ref: 'Bill', required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 80 },
  qty: { type: Number, required: true, min: 1, max: 99, validate: Number.isInteger },
  unitPrice: { type: Number, required: true, min: 0, validate: Number.isInteger },
  lineTotal: { type: Number, required: true, min: 0, validate: Number.isInteger },
  position: { type: Number, default: 0 },
}, { versionKey: false });

module.exports = mongoose.model('Item', itemSchema);
