// Local play-test server for Barisan Senja — Taklukkan Teluk.
//
// The shipped game is plain static files under game/, and this little
// server exists only so a desktop browser can load them over http
// during development (ES modules refuse to load from file:// in some
// browsers). It is not part of the entry the judge reads.
//
//   node serve.ts              # http://localhost:8080
//   node serve.ts --port 9000  # pick another port
//
// Deliberately boring: GET a path, get the file, nothing cached, and
// anything that tries to climb out of game/ is turned away.

import { createReadStream, statSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const GAME_FOLDER = resolve(
  join(fileURLToPath(new URL('.', import.meta.url)), 'game'),
);
const DEFAULT_PORT = 8080;

/** Content types for the handful of file kinds this game actually ships. */
const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.wav': 'audio/wav',
  '.txt': 'text/plain; charset=utf-8',
};

/** Read `--port <number>` from the command line, falling back safely. */
function chosenPort(argv: string[]): number {
  const flagAt = argv.indexOf('--port');
  if (flagAt === -1) return DEFAULT_PORT;
  const parsed = Number(argv[flagAt + 1]);
  const usable = Number.isInteger(parsed) && parsed > 0 && parsed < 65_536;
  return usable ? parsed : DEFAULT_PORT;
}

function replyPlain(response: ServerResponse, status: number, text: string): void {
  response.writeHead(status, { 'content-type': 'text/plain; charset=utf-8' });
  response.end(text);
}

/**
 * Turn a request URL into a file inside game/, or null when the path
 * is malformed or escapes the game folder. Directory requests land on
 * that directory's index.html, which is how "/" reaches the game page.
 */
function fileForRequest(rawUrl: string | undefined): string | null {
  let pathname: string;
  try {
    pathname = decodeURIComponent(new URL(rawUrl ?? '/', 'http://localhost').pathname);
  } catch {
    return null;
  }
  if (pathname.endsWith('/')) pathname += 'index.html';
  const candidate = resolve(join(GAME_FOLDER, normalize(pathname)));
  const insideGame = candidate === GAME_FOLDER || candidate.startsWith(GAME_FOLDER + sep);
  return insideGame ? candidate : null;
}

function handleRequest(request: IncomingMessage, response: ServerResponse): void {
  const file = fileForRequest(request.url);
  if (file === null) {
    replyPlain(response, 403, 'forbidden');
    return;
  }

  let size: number;
  try {
    const stats = statSync(file);
    if (!stats.isFile()) throw new Error('not a regular file');
    size = stats.size;
  } catch {
    replyPlain(response, 404, 'not found');
    return;
  }

  response.writeHead(200, {
    'content-type': CONTENT_TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream',
    'content-length': size,
    // Play-testing wants the file on disk right now, never a cached copy.
    'cache-control': 'no-store',
  });
  createReadStream(file).pipe(response);
}

const port = chosenPort(process.argv.slice(2));
createServer(handleRequest).listen(port, '127.0.0.1', () => {
  console.log(`Barisan Senja is playable at http://localhost:${port}`);
});
