'use strict';
// Sample receipts for demo mode and tests. The fingerprint of each photo is
// worked out from the file itself, so a photo only matches if it is exactly
// one of the shipped samples.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DIR = path.join(__dirname, '..', '..', 'demo');
let cache = null;

function load() {
  if (cache) return cache;
  cache = new Map();
  const list = JSON.parse(fs.readFileSync(path.join(DIR, 'samples.json'), 'utf8'));
  for (const s of list) {
    const file = path.join(DIR, s.file);
    if (!fs.existsSync(file)) continue;
    const hash = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
    cache.set(hash, { ...s, path: file });
  }
  return cache;
}

module.exports = {
  byHash: (hash) => load().get(hash) || null,
  all: () => [...load().values()],
  dir: DIR,
};
