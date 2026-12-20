'use strict';
const mongoose = require('mongoose');

function notFound(_req, res) { res.status(404).json({ error: 'Not found.' }); }

// Turns any error into a short message the user can act on.
function errorHandler(err, _req, res, _next) {
  if (err instanceof mongoose.Error.ValidationError) {
    return res.status(400).json({ error: Object.values(err.errors)[0].message });
  }
  if (err instanceof mongoose.Error.CastError) return res.status(404).json({ error: 'Not found.' });
  if (err.code === 11000) return res.status(409).json({ error: 'That already exists.' });
  if (err.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: 'The photo is larger than 8 MB.' });
  const status = err.status || 500;
  if (status >= 500 && process.env.NODE_ENV !== 'test') console.error(err);
  const body = { error: status >= 500 && !err.expose && !err.status ? 'Something went wrong. Please try again.' : err.message };
  if (err.details) body.details = err.details;
  return res.status(status).json(body);
}

module.exports = { notFound, errorHandler };
