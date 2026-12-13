// Barisan Senja — Taklukkan Teluk: entry packer for make.fun's
// best-turn-based-tactics-game bounty.
//
// What this program does, start to finish:
//   1. Copy the playable static game (game/) next to this file into the
//      output folder, together with the screenshots/ evidence images.
//   2. Ask the vendored make.fun library to summarise that output folder
//      as dossier.json — the document the judge reads instead of playing.
//   3. If the library refuses the entry, print every problem we can find
//      locally (not just the first one it hit) and exit non-zero, so a
//      broken entry is obvious before it is ever submitted.
//
// Runtime contract: Node 22, standard library only, nothing installed and
// no network. In the grader the output folder is /output; anywhere else,
// point MAKEFUN_OUTPUT_DIR at a folder of your own, for example:
//   MAKEFUN_OUTPUT_DIR=out node main.ts
// Running it twice over the same game/ and screenshots/ must produce
// byte-identical output, so nothing here stamps times or random values
// into what it writes.

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync } from 'node:fs';
import { openSync, closeSync, readSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

// The scorer's limits for this bounty. Only text_max_bytes changes the
// dossier bytes themselves; the rest mirror refusals the scorer would
// make anyway (at most four screenshots of 256 KiB each, at most 993
// entries and 48 MiB under game/, no game path longer than 1000 bytes),
// so passing them here keeps a local run honest.
const BOUNTY_CAPS: DossierCaps = {
  text_max_bytes: 163_840,
  screenshots: { max: 4, max_bytes: 262_144 },
  game_max_files: 993,
  game_max_bytes: 50_331_648,
  game_path_max_bytes: 1_000,
};

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

stageEntryFiles(repoRoot, outputDir);

try {
  const dossier = buildDossier(outputDir, BOUNTY_CAPS);
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
} catch (error) {
  if (!(error instanceof DossierError)) throw error;
  console.error(explainRefusal(outputDir, error));
  process.exitCode = 1;
}

/**
 * Lay the entry out in the output folder: game/ as-is, and screenshots/
 * as-is when present. The screenshots folder is always created, even if
 * the source tree has none, so the dossier step can report it as empty
 * rather than missing.
 */
function stageEntryFiles(from: string, to: string): void {
  mkdirSync(to, { recursive: true });
  cpSync(join(from, 'game'), join(to, 'game'), { recursive: true });
  mkdirSync(join(to, 'screenshots'), { recursive: true });
  const shotsSource = join(from, 'screenshots');
  if (existsSync(shotsSource)) {
    cpSync(shotsSource, join(to, 'screenshots'), { recursive: true });
  }
}

/** Thousands separators, fixed locale so messages read the same anywhere. */
function grouped(value: number): string {
  return value.toLocaleString('en-US');
}

function isFolder(path: string): boolean {
  try {
    return lstatSync(path).isDirectory();
  } catch {
    return false;
  }
}

interface WalkedFile {
  relativePath: string;
  bytes: number;
}

/**
 * Walk a tree depth-first, collecting plain files and noting anything
 * that is neither a file nor a folder (links and special files have no
 * place in a static game the grader unpacks blindly).
 */
function walkTree(root: string, label: string, problems: string[]): WalkedFile[] {
  const files: WalkedFile[] = [];
  const pending: string[] = [''];
  while (pending.length > 0) {
    const prefix = pending.pop() as string;
    const folder = prefix === '' ? root : join(root, prefix);
    let entries;
    try {
      entries = readdirSync(folder, { withFileTypes: true });
    } catch {
      problems.push(`${label}/${prefix} cannot be read`);
      continue;
    }
    for (const entry of entries) {
      const relativePath = prefix === '' ? entry.name : `${prefix}/${entry.name}`;
      const stats = lstatSync(join(root, relativePath));
      if (stats.isDirectory()) {
        pending.push(relativePath);
      } else if (stats.isFile()) {
        files.push({ relativePath, bytes: stats.size });
      } else {
        problems.push(
          `${label}/${relativePath} is a link or special file; only plain files and folders belong here`,
        );
      }
    }
  }
  return files;
}

/** Count every entry (files plus folders) under a tree. */
function countEntries(root: string): number {
  let total = 0;
  const pending: string[] = [''];
  while (pending.length > 0) {
    const prefix = pending.pop() as string;
    let entries;
    try {
      entries = readdirSync(prefix === '' ? root : join(root, prefix), {
        withFileTypes: true,
      });
    } catch {
      continue;
    }
    for (const entry of entries) {
      total += 1;
      if (entry.isDirectory()) {
        pending.push(prefix === '' ? entry.name : `${prefix}/${entry.name}`);
      }
    }
  }
  return total;
}

/** Problems with the staged game/ tree, judged against the bounty caps. */
function gameProblems(output: string): string[] {
  const problems: string[] = [];
  const gameDir = join(output, 'game');
  if (!isFolder(gameDir)) {
    problems.push('game/ is missing or not a folder; the playable page belongs at game/index.html');
    return problems;
  }

  const files = walkTree(gameDir, 'game', problems);
  const entryCount = countEntries(gameDir);
  const maxEntries = BOUNTY_CAPS.game_max_files ?? Number.POSITIVE_INFINITY;
  if (entryCount > maxEntries) {
    problems.push(`game/ holds ${grouped(entryCount)} files and folders (limit ${grouped(maxEntries)})`);
  }

  const totalBytes = files.reduce((sum, file) => sum + file.bytes, 0);
  const maxBytes = BOUNTY_CAPS.game_max_bytes ?? Number.POSITIVE_INFINITY;
  if (totalBytes > maxBytes) {
    const heaviest = [...files]
      .sort((a, b) => b.bytes - a.bytes)
      .slice(0, 3)
      .map((file) => `game/${file.relativePath} (${grouped(file.bytes)} bytes)`)
      .join(', ');
    problems.push(`game/ files total ${grouped(totalBytes)} bytes (limit ${grouped(maxBytes)}); heaviest: ${heaviest}`);
  }

  const maxPathBytes = BOUNTY_CAPS.game_path_max_bytes ?? GAME_PATH_MAX_BYTES;
  const overlong = files.filter(
    (file) => Buffer.byteLength(file.relativePath) > maxPathBytes,
  );
  for (const file of overlong.slice(0, 5)) {
    problems.push(
      `game/${file.relativePath} has a ${grouped(Buffer.byteLength(file.relativePath))}-byte path (limit ${grouped(maxPathBytes)})`,
    );
  }
  if (overlong.length > 5) {
    problems.push(`...plus ${grouped(overlong.length - 5)} more overlong paths under game/`);
  }

  const indexPage = files.find((file) => file.relativePath === 'index.html');
  if (indexPage === undefined) {
    problems.push('game/index.html is missing; that page is what a browser opens first');
  } else if (indexPage.bytes > INDEX_HTML_MAX_BYTES) {
    problems.push(
      `game/index.html is ${grouped(indexPage.bytes)} bytes (limit ${grouped(INDEX_HTML_MAX_BYTES)})`,
    );
  }
  return problems;
}

/** True when a file starts with the PNG or JPEG magic bytes. */
function looksLikeImage(path: string): boolean {
  const head = Buffer.alloc(8);
  const handle = openSync(path, 'r');
  try {
    readSync(handle, head, 0, head.length, 0);
  } finally {
    closeSync(handle);
  }
  const pngMagic = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  const isPng = pngMagic.every((byte, index) => head[index] === byte);
  const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
  return isPng || isJpeg;
}

/** Problems with the staged screenshots/, judged against the bounty caps. */
function screenshotProblems(output: string): string[] {
  const problems: string[] = [];
  const shotsDir = join(output, 'screenshots');
  if (!isFolder(shotsDir)) {
    problems.push('screenshots/ is missing or not a folder; it holds the PNG/JPEG evidence, first by name is the cover');
    return problems;
  }

  const names = readdirSync(shotsDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && !entry.name.startsWith('.'))
    .map((entry) => entry.name)
    .sort();

  const maxShots = Math.min(BOUNTY_CAPS.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(
    BOUNTY_CAPS.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES,
    DOSSIER_MAX_BYTES,
  );

  if (names.length === 0) {
    problems.push('screenshots/ holds no image; at least the cover shot is required');
  }
  if (names.length > maxShots) {
    problems.push(`screenshots/ holds ${grouped(names.length)} files (limit ${grouped(maxShots)}): ${names.join(', ')}`);
  }

  for (const name of names) {
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
      problems.push(`screenshots/${name}: names are letters, digits and . _ -, up to 128 characters, never starting with . or -`);
    }
    const path = join(shotsDir, name);
    const bytes = lstatSync(path).size;
    if (bytes > maxShotBytes) {
      problems.push(`screenshots/${name} is ${grouped(bytes)} bytes (limit ${grouped(maxShotBytes)})`);
    }
    if (!looksLikeImage(path)) {
      problems.push(`screenshots/${name} is neither a PNG nor a JPEG`);
    }
  }
  return problems;
}

/**
 * The stderr report for a refused entry: every local problem we can
 * name, then the library's own first refusal for the record.
 */
function explainRefusal(output: string, refusal: DossierError): string {
  let problems: string[] = [];
  try {
    problems = [...gameProblems(output), ...screenshotProblems(output)];
  } catch {
    problems = [];
  }
  if (problems.length === 0) {
    return `Barisan Senja packer: no dossier.json written — ${refusal.message}`;
  }
  const heading =
    problems.length === 1
      ? 'Barisan Senja packer: no dossier.json written — 1 problem to fix:'
      : `Barisan Senja packer: no dossier.json written — ${problems.length} problems to fix:`;
  return [
    heading,
    ...problems.map((problem) => `  - ${problem}`),
    `(the vendored library stopped at the first of these: ${refusal.message})`,
  ].join('\n');
}
