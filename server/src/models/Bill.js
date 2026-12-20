'use strict';
const mongoose = require('mongoose');

const fils = { type: Number, min: 0, validate: (v) => v == null || Number.isInteger(v) };

const dinerSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 40 },
  settled: { type: Boolean, default: false },
  itemsShare: fils,
  vatShare: fils,
  serviceShare: fils,
  total: fils,
}, { _id: false });

const billSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  group: { type: mongoose.Schema.Types.ObjectId, ref: 'Group', default: null },
  restaurant: { type: String, trim: true, maxlength: 80, default: '' },
  date: { type: Date, default: Date.now },
  currency: { type: String, enum: ['BHD'], default: 'BHD' },
  source: { type: String, enum: ['ai', 'demo', 'manual'], default: 'manual' },
  vat: { ...fils, default: 0 },
  serviceCharge: { ...fils, default: 0 },
  receiptTotal: { ...fils, default: null },
  payer: { type: String, trim: true, default: null },
  diners: { type: [dinerSchema], validate: (v) => v.length > 0 && v.length <= 30 },
}, { timestamps: true });

billSchema.virtual('status').get(function status() {
  const others = this.diners.filter((d) => d.name !== this.payer && d.total > 0);
  return others.length && others.every((d) => d.settled) ? 'settled' : 'open';
});
billSchema.set('toJSON', { virtuals: true, versionKey: false });

module.exports = mongoose.model('Bill', billSchema);
