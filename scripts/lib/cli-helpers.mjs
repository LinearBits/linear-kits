import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const MONOREPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

/**
 * Dynamically discovers every kit workspace under `packages/<slug>/`.
 */
export function discoverKits(rootDir = MONOREPO_ROOT) {
  const packagesDir = join(rootDir, 'packages');
  if (!existsSync(packagesDir)) return [];

  const entries = readdirSync(packagesDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.') && !entry.name.startsWith('_'))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b, 'en'));

  return entries
    .map((slug) => {
      const dir = join(packagesDir, slug);
      const pkgPath = join(dir, 'package.json');
      if (!existsSync(pkgPath)) return null;
      const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
      return {
        slug,
        dir,
        relDir: `packages/${slug}`,
        packageName: pkg.name,
        version: pkg.version,
        license: pkg.license ?? '',
        description: pkg.description ?? '',
        homepage:
          pkg.homepage ??
          `https://github.com/LinearBits/linear-kits/tree/main/packages/${slug}#readme`,
        exports: pkg.exports ?? {},
        dependencies: pkg.dependencies ?? {},
        peerDependencies: pkg.peerDependencies ?? {},
        bundleDependencies: Array.isArray(pkg.bundleDependencies) ? pkg.bundleDependencies : [],
        pkg,
      };
    })
    .filter(Boolean);
}

/**
 * Prefers the monorepo-local `npm@12.2.3` binary when installed so packing
 * bundled overrides never hits npm 11.17 resolution bugs.
 */
export function resolveNpmCommand(rootDir = MONOREPO_ROOT) {
  const localBin = join(
    rootDir,
    'node_modules',
    '.bin',
    process.platform === 'win32' ? 'npm.cmd' : 'npm',
  );
  if (existsSync(localBin)) return localBin;
  return process.platform === 'win32' ? 'npm.cmd' : 'npm';
}
