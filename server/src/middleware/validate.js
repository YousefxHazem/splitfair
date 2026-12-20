'use strict';
const { validationResult } = require('express-validator');

function validate(req, res, next) {
  const result = validationResult(req);
  if (result.isEmpty()) return next();
  const first = result.array()[0];
  return res.status(400).json({ error: first.msg, field: first.path });
}

module.exports = { validate };
