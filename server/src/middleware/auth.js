'use strict';
const jwt = require('jsonwebtoken');
const config = require('../config');

// Every protected route goes through this check. The token is the only proof
// of who is calling; nothing the browser says about the user is trusted.
function requireAuth(req, res, next) {
  const header = req.get('Authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Please sign in.' });
  try {
    const payload = jwt.verify(token, config.jwtSecret);
    req.user = { id: payload.sub, name: payload.name };
    return next();
  } catch {
    return res.status(401).json({ error: 'Your session has ended. Please sign in again.' });
  }
}

function signToken(user) {
  return jwt.sign({ sub: String(user._id), name: user.name }, config.jwtSecret, { expiresIn: config.jwtExpiresIn });
}

module.exports = { requireAuth, signToken };
