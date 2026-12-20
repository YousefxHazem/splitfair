'use strict';
const express = require('express');
const multer = require('multer');
const { rateLimit } = require('express-rate-limit');
const config = require('../config');
const { requireAuth } = require('../middleware/auth');
const { ReceiptReader } = require('../services/receiptReader');

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: config.maxUploadBytes, files: 1 } });
const reader = new ReceiptReader();
// Each receipt costs an API call, so each user gets a fair number per hour.
const limiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 30, keyGenerator: (req) => req.user.id,
  message: { error: 'You have read many receipts this hour. Please try again later or add items by hand.' } });

router.get('/mode', requireAuth, (_req, res) => res.json({ mode: reader.mode }));

// The photo is read and then dropped. It is never written to disk or the
// database (constraint 6, data privacy).
router.post('/extract', requireAuth, limiter, upload.single('photo'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Choose a photo of the receipt first.' });
  const started = Date.now();
  const result = await reader.extract(req.file.buffer, req.file.mimetype);
  return res.json({ ...result, ms: Date.now() - started });
});

module.exports = router;
