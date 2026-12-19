import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export function dataFile(name) {
  const root = process.env.LOCALAPPDATA;
  if (!root) throw Error('LOCALAPPDATA unavailable');
  const dir = join(root, 'Codex-WideView');
  mkdirSync(dir, { recursive: true });
  return pathToFileURL(join(dir, name));
}
