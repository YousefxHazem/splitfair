'use strict';
const express = require('express');
const bcrypt = require('bcryptjs');
const { rateLimit } = require('express-rate-limit');
const { body } = require('express-validator');
const { User } = require('../models');
const { validate } = require('../middleware/validate');
const { requireAuth, signToken } = require('../middleware/auth');

const router = express.Router();
const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false,
  message: { error: 'Too many attempts. Please wait a few minutes.' } });

router.post('/register', limiter,
  body('name').trim().isLength({ min: 2, max: 60 }).withMessage('Enter your name.'),
  body('email').trim().isEmail().withMessage('Enter a valid e-mail address.').normalizeEmail(),
  body('password').isLength({ min: 8, max: 100 }).withMessage('The password needs at least 8 characters.'),
  validate,
  async (req, res) => {
    const exists = await User.exists({ email: req.body.email });
    if (exists) return res.status(409).json({ error: 'An account with this e-mail already exists.' });
    const passwordHash = await bcrypt.hash(req.body.password, 12);
    const user = await User.create({ name: req.body.name, email: req.body.email, passwordHash });
    return res.status(201).json({ token: signToken(user), user });
  });

router.post('/login', limiter,
  body('email').trim().isEmail().withMessage('Enter a valid e-mail address.').normalizeEmail(),
  body('password').isString().notEmpty().withMessage('Enter your password.'),
  validate,
  async (req, res) => {
    const user = await User.findOne({ email: req.body.email }).select('+passwordHash');
    const ok = user && await bcrypt.compare(req.body.password, user.passwordHash);
    if (!ok) return res.status(401).json({ error: 'The e-mail or password is not correct.' });
    return res.json({ token: signToken(user), user });
  });

router.get('/me', requireAuth, async (req, res) => {
  const user = await User.findById(req.user.id);
  if (!user) return res.status(401).json({ error: 'Please sign in.' });
  return res.json({ user });
});

module.exports = router;
