import { execFileSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { MONOREPO_ROOT, discoverKits, resolveNpmCommand } from './lib/cli-helpers.mjs';

const { values } = parseArgs({
  options: {
    out: { type: 'string' },
    only: { type: 'string', multiple: true },
  },
});

const outDir = resolve(MONOREPO_ROOT, values.out?.trim() || '.local/tarballs');
mkdirSync(outDir, { recursive: true });

const onlySet = new Set(
  (values.only ?? [])
    .flatMap((v) => v.split(','))
    .map((v) => v.trim())
    .filter(Boolean),
);

const allKits = discoverKits(MONOREPO_ROOT);
const selected =
  onlySet.size === 0
    ? allKits
    : allKits.filter((k) => onlySet.has(k.slug) || onlySet.has(k.packageName));

if (selected.length === 0) {
  console.error(`No matching kit workspaces found for: ${[...onlySet].join(', ')}`);
  process.exit(1);
}

const npmBin = resolveNpmCommand(MONOREPO_ROOT);

function expectedTarballName(packageName, version) {
  return `${packageName.replace(/^@/, '').replaceAll('/', '-')}-${version}.tgz`;
}

function listNestedPackages(nodeModulesDir, out = []) {
  if (!existsSync(nodeModulesDir)) return out;
  for (const entry of readdirSync(nodeModulesDir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const full = join(nodeModulesDir, entry.name);
    if (entry.name.startsWith('@') && entry.isDirectory()) {
      for (const scoped of readdirSync(full, { withFileTypes: true })) {
        if (!scoped.isDirectory()) continue;
        const scopedDir = join(full, scoped.name);
        if (existsSync(join(scopedDir, 'package.json'))) out.push(scopedDir);
      }
    } else if (entry.isDirectory() && existsSync(join(full, 'package.json'))) {
      out.push(full);
    }
  }
  return out;
}

function collectBundledDependencyClosure(kit) {
  const peerSet = new Set(Object.keys(kit.peerDependencies ?? {}));
  const resolved = new Map();
  const queue = [...kit.bundleDependencies];

  const locate = (depName) => {
    const localCandidate = join(kit.dir, 'node_modules', depName);
    if (existsSync(join(localCandidate, 'package.json'))) return localCandidate;
    const rootCandidate = join(MONOREPO_ROOT, 'node_modules', depName);
    if (existsSync(join(rootCandidate, 'package.json'))) return rootCandidate;
    return null;
  };

  while (queue.length > 0) {
    const depName = queue.shift();
    if (resolved.has(depName) || peerSet.has(depName)) continue;
    const depDir = locate(depName);
    if (!depDir) {
      if (kit.bundleDependencies.includes(depName)) {
        throw new Error(`${kit.packageName}: missing bundled dependency on disk: ${depName}`);
      }
      continue;
    }
    resolved.set(depName, depDir);

    const inspectManifest = (dir) => {
      const manifest = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
      for (const child of Object.keys(manifest.dependencies ?? {})) {
        if (!resolved.has(child) && !peerSet.has(child)) queue.push(child);
      }
      for (const child of Object.keys(manifest.optionalDependencies ?? {})) {
        if (!resolved.has(child) && !peerSet.has(child) && locate(child)) queue.push(child);
      }
      for (const nestedDir of listNestedPackages(join(dir, 'node_modules'))) {
        inspectManifest(nestedDir);
      }
    };

    inspectManifest(depDir);
  }

  return resolved;
}

function packWorkspaceWithBundledDeps(kit) {
  const stageDir = mkdtempSync(join(tmpdir(), `lb-kit-pack-${kit.slug}-`));
  try {
    for (const item of ['package.json', 'LICENSE', 'README.md', 'dist', 'scripts']) {
      const src = join(kit.dir, item);
      if (existsSync(src)) {
        cpSync(src, join(stageDir, item), { recursive: true });
      }
    }
    const closure = collectBundledDependencyClosure(kit);
    for (const [depName, srcDir] of closure) {
      const dstDir = join(stageDir, 'node_modules', depName);
      mkdirSync(dirname(dstDir), { recursive: true });
      cpSync(srcDir, dstDir, { recursive: true, dereference: true });
    }
    const verifyScript = join(stageDir, 'scripts', 'check-runtime-dependencies.mjs');
    if (existsSync(verifyScript)) {
      execFileSync(process.execPath, [verifyScript], { cwd: stageDir, stdio: 'inherit' });
    }
    execFileSync(
      npmBin,
      ['pack', '--ignore-scripts', '--pack-destination', outDir],
      { cwd: stageDir, stdio: 'inherit' },
    );
  } finally {
    rmSync(stageDir, { recursive: true, force: true });
  }
}

function verifyBundledTarball(kit, tarballPath) {
  if (kit.bundleDependencies.length === 0) return;
  const listing = execFileSync('tar', ['-tzf', tarballPath], {
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
  });
  const entries = new Set(listing.split('\n').filter(Boolean));
  const missing = kit.bundleDependencies.filter(
    (dep) => !entries.has(`package/node_modules/${dep}/package.json`),
  );
  if (missing.length > 0) {
    throw new Error(
      `${kit.packageName}: packed tarball ${tarballPath} is missing bundled dependencies: ${missing.join(', ')}`,
    );
  }
  const leakedPeers = Object.keys(kit.peerDependencies ?? {}).filter((peer) =>
    entries.has(`package/node_modules/${peer}/package.json`),
  );
  if (leakedPeers.length > 0) {
    throw new Error(
      `${kit.packageName}: packed tarball ${tarballPath} unexpectedly bundled peerDependencies: ${leakedPeers.join(', ')}`,
    );
  }
  const bundledPkgCount = [...entries].filter(
    (e) => e.startsWith('package/node_modules/') && e.endsWith('/package.json'),
  ).length;
  console.log(
    `✓ Verified ${kit.bundleDependencies.length} declared bundled deps (${bundledPkgCount} bundled package manifests, 0 leaked peers) inside ${expectedTarballName(kit.packageName, kit.version)}`,
  );
}

for (const kit of selected) {
  if (kit.pkg.scripts?.build) {
    execFileSync(npmBin, ['run', 'build', '-w', kit.packageName], {
      cwd: MONOREPO_ROOT,
      stdio: 'inherit',
    });
  }
  if (kit.bundleDependencies.length > 0) {
    packWorkspaceWithBundledDeps(kit);
  } else {
    execFileSync(
      npmBin,
      ['pack', '--workspace', kit.packageName, '--pack-destination', outDir],
      { cwd: MONOREPO_ROOT, stdio: 'inherit' },
    );
  }
  const tarballPath = join(outDir, expectedTarballName(kit.packageName, kit.version));
  if (!existsSync(tarballPath)) {
    throw new Error(`Expected tarball ${tarballPath} after packing ${kit.packageName}`);
  }
  verifyBundledTarball(kit, tarballPath);
}

console.log(`✓ Packed ${selected.length} kit tarball(s) into ${outDir}`);
