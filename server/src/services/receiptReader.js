'use strict';
// ReceiptReader: the only part of SplitFair that talks to the Claude API.
// It sends the receipt photo, asks for the lines in a fixed structure
// (a forced tool call, so the answer is always valid JSON), then checks
// and converts the result to fils before anything else sees it.
const crypto = require('crypto');
const Anthropic = require('@anthropic-ai/sdk');
const config = require('../config');
const demo = require('./demoReceipts');
const { toFils } = require('./splitEngine');

const MEDIA_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

const RECEIPT_TOOL = {
  name: 'record_receipt',
  description: 'Record every purchased line on a restaurant receipt.',
  input_schema: {
    type: 'object',
    properties: {
      restaurant: { type: 'string', description: 'Restaurant name as printed, or empty.' },
      date: { type: 'string', description: 'Date on the receipt as YYYY-MM-DD, or empty.' },
      currency: { type: 'string', description: 'Currency code, for example BHD.' },
      items: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            qty: { type: 'integer', minimum: 1 },
            unit_price: { type: 'string', description: 'Price of one unit, digits with up to 3 decimals.' },
            line_total: { type: 'string', description: 'qty multiplied by unit price, as printed.' },
          },
          required: ['name', 'qty', 'line_total'],
        },
      },
      vat: { type: 'string', description: 'VAT amount, "0" if none.' },
      service_charge: { type: 'string', description: 'Service charge amount, "0" if none.' },
      total: { type: 'string', description: 'Grand total as printed.' },
    },
    required: ['items', 'vat', 'service_charge', 'total'],
  },
};

const PROMPT = [
  'This is a photo of a restaurant receipt from Bahrain. Prices are in Bahraini dinars with three decimals (fils).',
  'Call record_receipt with every food and drink line. Keep item names short and as printed.',
  'Do not list subtotal, VAT, service charge, discount or total lines as items.',
  'If a line shows a quantity, give the unit price and the line total. Write amounts with digits only, for example 3.450.',
  'If something cannot be read, give your best reading; the user will check every line.',
].join(' ');

class ReceiptReader {
  constructor({ apiKey = config.anthropicKey, model = config.claudeModel } = {}) {
    this.apiKey = apiKey;
    this.model = model;
    this.client = apiKey ? new Anthropic({ apiKey }) : null;
  }

  get mode() { return this.client ? 'ai' : 'demo'; }

  async extract(buffer, mediaType) {
    if (!MEDIA_TYPES.has(mediaType)) {
      const err = new Error('Please upload a JPG, PNG or WebP photo.'); err.status = 415; throw err;
    }
    if (!this.client) return this.demoExtract(buffer);

    const response = await this.client.messages.create({
      model: this.model,
      max_tokens: 2000,
      tools: [RECEIPT_TOOL],
      tool_choice: { type: 'tool', name: 'record_receipt' },
      messages: [{
        role: 'user',
        content: [
          { type: 'image', source: { type: 'base64', media_type: mediaType, data: buffer.toString('base64') } },
          { type: 'text', text: PROMPT },
        ],
      }],
    });
    const call = response.content.find((c) => c.type === 'tool_use');
    if (!call) { const err = new Error('The receipt could not be read. Please add the items by hand.'); err.status = 502; throw err; }
    return { ...this.validate(call.input), source: 'ai' };
  }

  // Demo mode: used when no API key is set (for example offline in the exam
  // room). It recognises the sample receipts shipped with the project by
  // their fingerprint and returns their known lines. Any other photo is
  // refused with a clear message instead of made-up data.
  demoExtract(buffer) {
    const hash = crypto.createHash('sha256').update(buffer).digest('hex');
    const sample = demo.byHash(hash);
    if (!sample) {
      const err = new Error('AI reading is not set up on this server, so only the sample receipts can be read. You can still add the items by hand.');
      err.status = 503; throw err;
    }
    return { ...this.validate(sample.extraction), source: 'demo' };
  }

  // Turn the model's answer into clean numbers in fils and flag anything odd.
  validate(raw) {
    const warnings = [];
    const items = [];
    for (const line of raw.items || []) {
      const name = String(line.name || '').trim().slice(0, 80);
      const qty = Number.isInteger(line.qty) && line.qty > 0 ? line.qty : 1;
      let lineTotal = toFils(line.line_total);
      let unitPrice = toFils(line.unit_price ?? '');
      if (Number.isNaN(lineTotal) && !Number.isNaN(unitPrice)) lineTotal = unitPrice * qty;
      if (Number.isNaN(unitPrice) && !Number.isNaN(lineTotal)) unitPrice = Math.round(lineTotal / qty);
      if (!name || Number.isNaN(lineTotal)) { warnings.push(`A line could not be read: "${name || '?'}"`); continue; }
      if (unitPrice * qty !== lineTotal) warnings.push(`Check "${name}": ${qty} x price does not equal the line total.`);
      items.push({ name, qty, unitPrice, lineTotal });
    }
    const vat = toFils(raw.vat ?? '0');
    const serviceCharge = toFils(raw.service_charge ?? '0');
    const total = toFils(raw.total ?? '');
    const result = {
      restaurant: String(raw.restaurant || '').trim().slice(0, 80),
      date: /^\d{4}-\d{2}-\d{2}$/.test(raw.date || '') ? raw.date : null,
      items,
      vat: Number.isNaN(vat) ? 0 : vat,
      serviceCharge: Number.isNaN(serviceCharge) ? 0 : serviceCharge,
      receiptTotal: Number.isNaN(total) ? null : total,
      warnings,
    };
    if (result.receiptTotal != null) {
      const sum = items.reduce((a, i) => a + i.lineTotal, 0) + result.vat + result.serviceCharge;
      if (sum !== result.receiptTotal) warnings.push('The lines do not add up to the printed total. Please check the table.');
    }
    return result;
  }
}

module.exports = { ReceiptReader, RECEIPT_TOOL, PROMPT };
