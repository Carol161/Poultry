import { createServer } from './server.js';

const { app, start } = createServer();

// Export app for tests / tooling if needed
export { app };

start().catch((err) => {
  // eslint-disable-next-line no-console
  console.error('Fatal startup error:', err);
  process.exit(1);
});

