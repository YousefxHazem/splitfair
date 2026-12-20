'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const mongoose = require('mongoose');
const config = require('./config');

let memoryServer = null;

// Connects to MongoDB Atlas or a local MongoDB. For development and tests,
// DEV_MEMORY_DB=1 starts a temporary MongoDB instead, and --demo starts one
// that keeps its data in server/data, so nothing needs to be installed.
async function connect(uri = config.mongoUri) {
  if (config.useMemoryDb && uri === config.mongoUri) {
    const { MongoMemoryServer } = require('mongodb-memory-server');
    const instance = {};
    if (config.keepDemoData) {
      // On Windows the data goes in the user's AppData folder, which avoids
      // problems with folder names that are not in English.
      const dbPath = process.platform === 'win32'
        ? path.join(process.env.LOCALAPPDATA || os.homedir(), 'SplitFair', 'data')
        : path.join(__dirname, '..', 'data');
      fs.mkdirSync(dbPath, { recursive: true });
      Object.assign(instance, { dbPath, storageEngine: 'wiredTiger' });
    }
    memoryServer = await MongoMemoryServer.create({ binary: { version: '7.0.14' }, instance });
    uri = memoryServer.getUri('splitfair');
  }
  await mongoose.connect(uri);
  return mongoose.connection;
}

async function disconnect() {
  await mongoose.disconnect();
  if (memoryServer) await memoryServer.stop();
}

module.exports = { connect, disconnect };
