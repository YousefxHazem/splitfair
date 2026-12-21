'use strict';
const config = require('./config');
const db = require('./db');
const { createApp } = require('./app');

(async () => {
  await db.connect();
  // Demo data: always in memory mode, and on request (SEED_DEMO=1) with a real database, for example in Docker.
  if (config.useMemoryDb || process.env.SEED_DEMO === '1') await require('./seed').seed();
  const app = createApp();
  const server = app.listen(config.port, () => {
    console.log(`SplitFair running at http://localhost:${config.port}`);
    console.log(config.anthropicKey ? `Receipt reading: Claude API (${config.claudeModel})` : 'Receipt reading: demo mode (no API key set)');
    if (config.useMemoryDb) console.log('Demo account: yousef@splitfair.bh / SplitFair2026. Press Ctrl + C to stop.');
  });
  server.on('error', (e) => {
    if (e.code === 'EADDRINUSE') console.error(`Port ${config.port} is already in use. Close the other SplitFair window and start again.`);
    else console.error(e);
    db.disconnect().finally(() => process.exit(1));
  });
  // Stop the database cleanly so the demo data is saved.
  const stop = () => db.disconnect().finally(() => process.exit(0));
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
})().catch((err) => { console.error(err); process.exit(1); });
