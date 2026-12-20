'use strict';
const mongoose = require('mongoose');

const groupMemberSchema = new mongoose.Schema({
  group: { type: mongoose.Schema.Types.ObjectId, ref: 'Group', required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 40 },
  position: { type: Number, default: 0 },
});
groupMemberSchema.index({ group: 1, name: 1 }, { unique: true });

module.exports = mongoose.model('GroupMember', groupMemberSchema);
