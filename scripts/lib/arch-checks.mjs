import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { MONOREPO_ROOT, discoverKits } from './cli-helpers.mjs';

const SOURCE_EXTS = new Set(['.ts', '.tsx', '.mts', '.js', '.jsx', '.mjs']);
const RESOLVE_EXTS = ['.ts', '.tsx', '.mts', '.mjs', '.js', '.jsx'];
const EXPECTED_REPO_URL = 'git+https://github.com/LinearBits/linear-kits.git';
const EXPECTED_BUGS_URL = 'https://github.com/LinearBits/linear-kits/issues';

function toPosix(p) {
  return p.replaceAll('\\', '/');
}

function walkSources(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === 'preview') continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      walkSources(full, out);
    } else if (entry.isFile() && SOURCE_EXTS.has(extname(entry.name))) {
      out.push(full);
    }
  }
  return out;
}

function stripComments(code) {
  return code
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:\\])\/\/[^\n]*/g, '$1');
}

export function extractSpecifiers(content, { ignoreTypeOnly = false } = {}) {
  const stripped = stripComments(content);
  const specs = [];
  const patterns = [
    /\b(?:import|export)\s+(type\s+)?(?:[\s\S]*?\s+from\s+)?['"]([^'"]+)['"]/g,
    /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
  ];
  for (const match of stripped.matchAll(patterns[0])) {
    if (ignoreTypeOnly && match[1]) continue;
    specs.push(match[2]);
  }
  for (const match of stripped.matchAll(patterns[1])) {
    specs.push(match[1]);
  }
  return specs;
}

function statSafeIsFile(p) {
  try {
    return statSync(p).isFile();
  } catch {
    return false;
  }
}

function resolveLocalImport(fromFile, spec, kitRoot) {
  const base = resolve(dirname(fromFile), spec);
  if (base !== kitRoot && !base.startsWith(`${kitRoot}/`)) {
    return { escapesKit: true };
  }
  const attempts = [];
  if (extname(base)) {
    attempts.push(base);
    if (base.endsWith('.js')) {
      const stem = base.slice(0, -3);
      attempts.push(`${stem}.ts`, `${stem}.tsx`, `${stem}.mts`);
    }
    if (!SOURCE_EXTS.has(extname(base)) && statSafeIsFile(base)) {
      return { nonSource: true };
    }
  } else {
    for (const ext of RESOLVE_EXTS) attempts.push(base + ext);
    for (const ext of RESOLVE_EXTS) attempts.push(join(base, `index${ext}`));
  }
  for (const attempt of attempts) {
    if (statSafeIsFile(attempt)) return { path: attempt };
  }
  return { unresolved: true };
}

export function findImportCycles(nodes, adj) {
  let index = 0;
  const indices = new Map();
  const lowlink = new Map();
  const onStack = new Set();
  const stack = [];
  const sccs = [];

  function strongConnect(v) {
    indices.set(v, index);
    lowlink.set(v, index);
    index += 1;
    stack.push(v);
    onStack.add(v);
    for (const w of adj.get(v) ?? []) {
      if (!indices.has(w)) {
        strongConnect(w);
        lowlink.set(v, Math.min(lowlink.get(v), lowlink.get(w)));
      } else if (onStack.has(w)) {
        lowlink.set(v, Math.min(lowlink.get(v), indices.get(w)));
      }
    }
    if (lowlink.get(v) === indices.get(v)) {
      const comp = [];
      let w;
      do {
        w = stack.pop();
        onStack.delete(w);
        comp.push(w);
      } while (w !== v);
      if (comp.length > 1 || (adj.get(v) ?? []).includes(v)) sccs.push(comp.reverse());
    }
  }

  for (const v of nodes) {
    if (!indices.has(v)) strongConnect(v);
  }
  return sccs;
}

function checkReadmeLinks(readmePath, rootDir, violations) {
  if (!existsSync(readmePath)) return;
  const relReadme = toPosix(relative(rootDir, readmePath));
  const markdown = readFileSync(readmePath, 'utf8');
  const linkPattern = /\[[^\]]+\]\(([^)]+)\)/g;
  for (const match of markdown.matchAll(linkPattern)) {
    const rawTarget = match[1].trim();
    if (
      !rawTarget ||
      rawTarget.startsWith('#') ||
      /^(?:https?:|mailto:)/i.test(rawTarget)
    ) {
      continue;
    }
    const targetPath = rawTarget.split('#')[0].split('?')[0];
    if (!targetPath) continue;
    const resolved = resolve(dirname(readmePath), targetPath);
    if (!existsSync(resolved)) {
      violations.push(`[docs] ${relReadme} links to missing file '${targetPath}'`);
    }
  }
}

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

  checkReadmeLinks(join(rootDir, 'README.md'), rootDir, violations);

  const lockPath = join(rootDir, 'package-lock.json');
  const lockfile = existsSync(lockPath) ? JSON.parse(readFileSync(lockPath, 'utf8')) : null;

  let totalSourceFiles = 0;

  for (const kit of kits) {
    const { slug, dir, relDir, packageName, version, pkg } = kit;
    const expectedName = `@linearbits/${slug}`;

    if (packageName !== expectedName) {
      violations.push(
        `[metadata] ${relDir}/package.json name is ${JSON.stringify(packageName)} (expected ${JSON.stringify(expectedName)})`,
      );
    }
    if (pkg.license !== 'MIT') {
      violations.push(
        `[metadata] ${relDir}/package.json license is ${JSON.stringify(pkg.license)} (expected "MIT")`,
      );
    }
    if (pkg.linearbits?.kind !== 'lib' || pkg.linearbits?.pack !== false) {
      violations.push(
        `[metadata] ${relDir}/package.json must declare linearbits = { kind: "lib", pack: false }`,
      );
    }
    if (!pkg.exports?.['.']) {
      violations.push(`[metadata] ${relDir}/package.json must declare exports["."]`);
    }
    for (const requiredFile of ['LICENSE', 'README.md', 'dist']) {
      if (!Array.isArray(pkg.files) || !pkg.files.includes(requiredFile)) {
        violations.push(`[metadata] ${relDir}/package.json files must include "${requiredFile}"`);
      }
    }
    if (
      pkg.repository?.type !== 'git' ||
      pkg.repository?.url !== EXPECTED_REPO_URL ||
      pkg.repository?.directory !== relDir
    ) {
      violations.push(
        `[metadata] ${relDir}/package.json repository must point to ${EXPECTED_REPO_URL} (directory: ${relDir})`,
      );
    }
    if (pkg.bugs?.url !== EXPECTED_BUGS_URL) {
      violations.push(`[metadata] ${relDir}/package.json bugs.url must be ${EXPECTED_BUGS_URL}`);
    }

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

    for (const section of ['dependencies', 'devDependencies']) {
      for (const [dep, spec] of Object.entries(pkg[section] ?? {})) {
        if (String(spec).startsWith('file:')) {
          violations.push(
            `[deps] ${relDir}/package.json ${section}.${dep} uses local file spec (${spec}); hoist dev-packs to root package.json`,
          );
        }
      }
    }

    if (existsSync(join(dir, 'dev-packs'))) {
      violations.push(`[layout] ${relDir}/dev-packs must not exist (use root dev-packs/)`);
    }
    if (existsSync(join(dir, 'package-lock.json'))) {
      violations.push(
        `[layout] ${relDir}/package-lock.json must not exist (use root package-lock.json)`,
      );
    }

    const kitLicensePath = join(dir, 'LICENSE');
    if (!existsSync(kitLicensePath)) {
      violations.push(`[license] ${relDir}/LICENSE missing (required in published npm tarballs)`);
    } else if (rootLicense && !readFileSync(kitLicensePath).equals(rootLicense)) {
      violations.push(`[license] ${relDir}/LICENSE drifted from root LICENSE`);
    }

    checkReadmeLinks(join(dir, 'README.md'), rootDir, violations);

    if (lockfile) {
      const lockedVersion = lockfile.packages?.[relDir]?.version;
      if (lockedVersion !== version) {
        violations.push(
          `[lockfile] package-lock.json packages["${relDir}"].version (${lockedVersion}) does not match package.json (${version})`,
        );
      }
    }

    // Source boundary & runtime cycle checks inside packages/<slug>/src
    const srcFiles = walkSources(join(dir, 'src')).sort();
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
          if (resolved.escapesKit) {
            violations.push(`[boundary] ${fromRel} escapes kit directory ${relDir}: '${spec}'`);
            continue;
          }
          if (resolved.unresolved) {
            violations.push(`[resolve] ${fromRel}: unresolved local import '${spec}'`);
            continue;
          }
          if (resolved.nonSource) continue;
          const targetRel = resolved.path ? relByFull.get(resolved.path) : null;
          if (targetRel && runtimeSpecs.has(spec)) {
            adj.get(fromRel).push(targetRel);
          }
          continue;
        }

        if (
          spec.startsWith('@/') ||
          spec.startsWith('@erp/') ||
          spec.startsWith('@job/') ||
          spec.startsWith('@linearbits/web')
        ) {
          violations.push(`[host-leak] ${fromRel} imports prohibited host module '${spec}'`);
          continue;
        }
        const pkgBase = spec.startsWith('@')
          ? spec.split('/').slice(0, 2).join('/')
          : spec.split('/')[0];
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
      const content = readFileSync(file, 'utf8');
      for (const spec of extractSpecifiers(content)) {
        if (
          spec.startsWith('@/') ||
          spec.startsWith('@erp/') ||
          spec.startsWith('@job/') ||
          spec.startsWith('@linearbits/web')
        ) {
          violations.push(`[host-leak] ${fromRel} imports prohibited host module '${spec}'`);
        } else {
          const pkgBase = spec.startsWith('@')
            ? spec.split('/').slice(0, 2).join('/')
            : spec.split('/')[0];
          if (siblingPackageNames.has(pkgBase) && pkgBase !== packageName) {
            violations.push(`[cross-kit] ${fromRel} imports sibling kit '${spec}'`);
          }
        }
      }
    }
  }

  return { kits, totalSourceFiles, violations };
}
