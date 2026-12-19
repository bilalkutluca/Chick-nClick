// Builds /sw.js (PBI-46): src/pwa/sw-entry.ts becomes its own file at the root of the site, and the list of files it
// caches and its version are written into it once the bundle is known.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import type { Plugin } from 'vite';

export const SW_ENTRY = resolve(import.meta.dirname, 'src/pwa/sw-entry.ts');
export const SW_FILE = 'sw.js';
const isMusic = (name: string) => name.includes('ChicknClick_Master');

function publicFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? publicFiles(path) : [path];
  });
}

export function pwaPlugin(publicDir = resolve(import.meta.dirname, 'public')): Plugin {
  return {
    name: 'chicknclick-pwa',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const sw = bundle[SW_FILE];
      if (!sw || sw.type !== 'chunk') throw new Error(`${SW_FILE} was not built`);
      // The music is left out: 3 MB, only fetched while its switch is on (PBI-45). The service worker keeps it once it
      // has been fetched. The sound effects are small and come with the game, so they play without a connection too
      const built = Object.keys(bundle).filter(
        (name) => name !== SW_FILE && !name.endsWith('.map') && !isMusic(name),
      );
      // URLs use "/" also when the build runs on Windows
      const fromPublic = publicFiles(publicDir).map((path) =>
        relative(publicDir, path).split(sep).join('/'),
      );
      const files = [...new Set([...built, ...fromPublic])].sort((a, b) => a.localeCompare(b));
      // A built name changes with its content; a file of public/ keeps its name, so its content goes into the version
      const hash = createHash('sha256').update(files.join('\n'));
      for (const name of fromPublic) hash.update(readFileSync(join(publicDir, name)));
      const urls = files.map((name) => `/${name}`);
      sw.code = sw.code
        .replace('__PWA_PRECACHE__', urls.join(','))
        .replace('__PWA_VERSION__', hash.digest('hex').slice(0, 12));
    },
  };
}
