import { existsSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import {
  extractSpecifiers,
  findImportCycles,
  packageBaseName,
  resolveLocalImport,
  toPosix,
  walkSources,
} from '@linearbits/arch-tools/graph';
import {
  checkMarkdownLinks,
  checkMemberMetadata,
  isProhibitedHostImport,
} from '@linearbits/arch-tools/monorepo';
import { MONOREPO_ROOT, discoverKits } from './cli-helpers.mjs';

export { extractSpecifiers, findImportCycles };

const EXPECTED_REPO_URL = 'git+https://github.com/LinearBits/linear-kits.git';
const EXPECTED_BUGS_URL = 'https://github.com/LinearBits/linear-kits/issues';

export function checkMonorepoArchitecture(rootDir = MONOREPO_ROOT) {
  const violations = [];
  const kits = discoverKits(rootDir);
  if (kits.length === 0) {
    violations.push('[workspace] no kit packages discovered under packages/*');
  }

  const siblingPackageNames = new Set(kits.map((k) => k.packageName));
  const rootPkgPath = join(rootDir, 'package.json');
  const rootPkg = existsSync(rootPkgPath) ? JSON.parse(readFileSync(rootPkgPath, 'utf8')) : null;
  const rootLicensePath = join(rootDir, 'LICENSE');
  const rootLicense = existsSync(rootLicensePath) ? readFileSync(rootLicensePath) : null;
  if (!rootLicense) {
    violations.push('[license] missing root LICENSE');
  }

  checkMarkdownLinks(rootDir, 'README.md', violations);
  const lockPath = join(rootDir, 'package-lock.json');
  const lockfile = existsSync(lockPath) ? JSON.parse(readFileSync(lockPath, 'utf8')) : null;

  let totalSourceFiles = 0;

  for (const kit of kits) {
    const { dir, relDir, packageName, pkg } = kit;
    checkMemberMetadata(kit, {
      expectedName: `@linearbits/${kit.slug}`,
      expectedLicense: 'MIT',
      expectedKind: 'lib',
      expectedPack: false,
      expectedExports: ['.'],
      requiredFiles: ['LICENSE', 'README.md', 'dist'],
      expectedRepoUrl: EXPECTED_REPO_URL,
      expectedBugsUrl: EXPECTED_BUGS_URL,
      rootLicense,
      lockfile,
      violations,
    });

    if (Array.isArray(pkg.bundleDependencies) && pkg.bundleDependencies.length > 0) {
      const deps = Object.keys(pkg.dependencies ?? {}).sort();
      const bundled = [...pkg.bundleDependencies].sort();
      if (JSON.stringify(deps) !== JSON.stringify(bundled)) {
        violations.push(
          `[bundle] ${relDir}/package.json bundleDependencies must match dependencies exactly`,
        );
      }
      if (rootPkg && (!rootPkg.overrides?.immutable || !rootPkg.overrides?.['linkify-it'])) {
        violations.push(
          `[bundle] root package.json overrides must pin audited immutable & linkify-it versions for ${packageName}`,
        );
      }
    }

    checkMarkdownLinks(rootDir, `${relDir}/README.md`, violations);

    const srcFiles = walkSources(join(dir, 'src'));
    totalSourceFiles += srcFiles.length;
    const relByFull = new Map(srcFiles.map((f) => [f, toPosix(relative(rootDir, f))]));
    const relFiles = [...relByFull.values()];
    const adj = new Map(relFiles.map((r) => [r, []]));

    for (const file of srcFiles) {
      const fromRel = relByFull.get(file);
      const content = readFileSync(file, 'utf8');
      const allSpecs = extractSpecifiers(content);
      const runtimeSpecs = new Set(extractSpecifiers(content, { ignoreTypeOnly: true }));

      for (const spec of allSpecs) {
        if (spec.startsWith('./') || spec.startsWith('../')) {
          const resolved = resolveLocalImport(file, spec, dir);
          if (resolved.escapesBoundary) {
            violations.push(`[boundary] ${fromRel} escapes kit directory ${relDir}: '${spec}'`);
          } else if (resolved.unresolved) {
            violations.push(`[resolve] ${fromRel}: unresolved local import '${spec}'`);
          } else if (!resolved.nonSource && resolved.path) {
            const targetRel = relByFull.get(resolved.path);
            if (targetRel && runtimeSpecs.has(spec)) adj.get(fromRel).push(targetRel);
          }
          continue;
        }

        if (isProhibitedHostImport(spec)) {
          violations.push(`[host-leak] ${fromRel} imports prohibited host module '${spec}'`);
          continue;
        }
        const pkgBase = packageBaseName(spec);
        if (siblingPackageNames.has(pkgBase) && pkgBase !== packageName) {
          violations.push(`[cross-kit] ${fromRel} imports sibling kit '${spec}'`);
        }
      }
    }

    for (const comp of findImportCycles(relFiles, adj)) {
      violations.push(`[cycle] circular runtime import in ${relDir}: ${comp.join(' -> ')} -> ${comp[0]}`);
    }

    for (const file of walkSources(join(dir, 'scripts'))) {
      const fromRel = toPosix(relative(rootDir, file));
      for (const spec of extractSpecifiers(readFileSync(file, 'utf8'))) {
        if (isProhibitedHostImport(spec)) {
          violations.push(`[host-leak] ${fromRel} imports prohibited host module '${spec}'`);
        } else {
          const pkgBase = packageBaseName(spec);
          if (siblingPackageNames.has(pkgBase) && pkgBase !== packageName) {
            violations.push(`[cross-kit] ${fromRel} imports sibling kit '${spec}'`);
          }
        }
      }
    }
  }

  return { kits, totalSourceFiles, violations };
}
