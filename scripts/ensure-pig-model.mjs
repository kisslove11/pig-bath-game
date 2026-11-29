// Ensures public/models/google-pig.glb exists before dev/build.
// Prefers the local base64 sidecar; falls back to the public Poly by Google URL.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const glbPath = join(root, 'public', 'models', 'google-pig.glb');
const b64Path = join(root, 'public', 'models', 'google-pig.glb.b64');
const REMOTE =
  'https://static.poly.pizza/b8cef0ea-b6ce-41f4-b5a6-4a9c9c9d5903.glb';

if (existsSync(glbPath)) {
  process.exit(0);
}

mkdirSync(dirname(glbPath), { recursive: true });

if (existsSync(b64Path)) {
  const { readFileSync } = await import('node:fs');
  writeFileSync(glbPath, Buffer.from(readFileSync(b64Path, 'utf8').trim(), 'base64'));
  console.log('[ensure-pig-model] restored google-pig.glb from base64');
  process.exit(0);
}

try {
  const res = await fetch(REMOTE);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 1000 || buf.slice(0, 4).toString() !== 'glTF') {
    throw new Error('downloaded file is not a valid GLB');
  }
  writeFileSync(glbPath, buf);
  console.log(`[ensure-pig-model] downloaded google-pig.glb (${buf.length} bytes)`);
} catch (err) {
  console.warn('[ensure-pig-model] failed to fetch pig GLB:', err);
}
