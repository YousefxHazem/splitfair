'use strict';
const mongoose = require('mongoose');

// A saved group of people who often eat out together.
const groupSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 60 },
}, { timestamps: true });

module.exports = mongoose.model('Group', groupSchema);
