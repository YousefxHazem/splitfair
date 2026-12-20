'use strict';
require('dotenv').config({ quiet: true });

const config = {
  port: Number(process.env.PORT) || 5000,
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/splitfair',
  useMemoryDb: process.env.DEV_MEMORY_DB === '1' || process.argv.includes('--demo'),
  // With --demo the built-in database keeps its data in server/data between runs.
  keepDemoData: process.argv.includes('--demo'),
  jwtSecret: process.env.JWT_SECRET || 'change-this-secret-before-deploying',
  jwtExpiresIn: '24h',
  anthropicKey: process.env.ANTHROPIC_API_KEY || '',
  claudeModel: process.env.CLAUDE_MODEL || 'claude-haiku-4-5',
  maxUploadBytes: 8 * 1024 * 1024,
};

module.exports = config;
