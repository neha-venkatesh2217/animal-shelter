import { once } from 'node:events';
import { createServer, preview } from 'vite';
import db from '../server/db.js';
import { ensureAccessSchema } from '../server/access-schema.js';

let backend;
let frontend;
let stopping = false;

async function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  if (frontend) {
    if (frontend.close) await frontend.close();
    else await new Promise((resolve) => frontend.httpServer.close(resolve));
  }
  if (backend?.listening) await new Promise((resolve) => backend.close(resolve));
  await db.end();
  process.exitCode = code;
}

process.on('SIGINT', () => void stop());
process.on('SIGTERM', () => void stop());

try {
  await db.query('SELECT 1');
  await ensureAccessSchema();
  console.log('Database connected.');
  ({ server: backend } = await import('../server/index.js'));
  if (!backend.listening) await once(backend, 'listening');

  const hostIndex = process.argv.indexOf('--host');
  // Use IPv4 loopback so both the numeric URL and localhost work on Windows.
  const host = hostIndex === -1 ? '127.0.0.1' : process.argv[hostIndex + 1] || '127.0.0.1';
  if (process.argv.includes('--preview')) {
    frontend = await preview({ preview: { host } });
  } else {
    frontend = await createServer({ server: { host } });
    await frontend.listen();
  }
  frontend.printUrls();
  console.log('Website and backend are running together. Press Ctrl+C to stop both.');
} catch (error) {
  console.error('Could not start the website:', error.code || error.message);
  console.error('Check database settings in .env and that ports 3001 and 5173 (4173 for preview) are available.');
  await stop(1);
}
