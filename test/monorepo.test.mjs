import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { checkMonorepoArchitecture, findImportCycles } from '../scripts/lib/arch-checks.mjs';
import { MONOREPO_ROOT, discoverKits } from '../scripts/lib/cli-helpers.mjs';
import {
  escapeHtml,
  extractPublicExports,
  renderHubHtml,
  renderKitPageHtml,
} from '../scripts/lib/preview-html.mjs';

test('discoverKits finds all 5 kit workspaces in deterministic sorted order', () => {
  const kits = discoverKits(MONOREPO_ROOT);
  assert.deepEqual(
    kits.map((k) => k.slug),
    ['block-editor', 'code-puzzle', 'draft-editor', 'rooms-3d', 'typealong'],
  );
  for (const kit of kits) {
    assert.equal(kit.packageName, `@linearbits/${kit.slug}`);
    assert.equal(kit.license, 'MIT');
    assert.match(kit.version, /^\d+\.\d+\.\d+$/);
  }
});

test('extractPublicExports extracts named, declared, and namespace exports', () => {
  const symbols = extractPublicExports(`
    export { Alpha, type Beta, Gamma as Renamed } from './a';
    export const delta = 1;
    export function epsilon() {}
    export interface Zeta {}
    export * as ns from './ns';
  `);
  assert.deepEqual(symbols, ['* as ns', 'Alpha', 'Beta', 'delta', 'epsilon', 'Renamed', 'Zeta']);
});

test('renderHubHtml and renderKitPageHtml escape untrusted characters cleanly', () => {
  assert.equal(escapeHtml('<script>"&"</script>'), '&lt;script&gt;&quot;&amp;&quot;&lt;/script&gt;');
  const kit = {
    slug: 'demo-kit',
    relDir: 'packages/demo-kit',
    packageName: '@linearbits/demo-kit',
    version: '1.0.1',
    license: 'MIT',
    description: 'A & <B>',
    homepage: 'https://github.com/LinearBits/linear-kits/tree/main/packages/demo-kit#readme',
    exports: { '.': { import: './dist/index.js', types: './dist/index.d.ts' } },
    dependencies: {},
    peerDependencies: { react: '^19.0.0' },
    bundleDependencies: [],
    pkg: { sideEffects: false },
  };
  const surfaces = new Map([['demo-kit', { entrySymbols: ['Widget'], exportKeys: ['.'], readme: '# <Demo>' }]]);
  const hubHtml = renderHubHtml([kit], surfaces);
  assert.match(hubHtml, /A &amp; &lt;B&gt;/);
  assert.match(hubHtml, /href="\.\/demo-kit\/index\.html"/);

  const pageHtml = renderKitPageHtml(kit, surfaces.get('demo-kit'), [kit]);
  assert.match(pageHtml, /# &lt;Demo&gt;/);
  assert.match(pageHtml, /Widget/);
});

test('findImportCycles detects directed cycles and ignores acyclic graphs', () => {
  const acyclic = new Map([
    ['a', ['b']],
    ['b', ['c']],
    ['c', []],
  ]);
  assert.deepEqual(findImportCycles(['a', 'b', 'c'], acyclic), []);

  const cyclic = new Map([
    ['a', ['b']],
    ['b', ['a']],
    ['c', []],
  ]);
  assert.equal(findImportCycles(['a', 'b', 'c'], cyclic).length, 1);
});

test('checkMonorepoArchitecture passes cleanly on linear-kits root', () => {
  const result = checkMonorepoArchitecture(MONOREPO_ROOT);
  assert.equal(result.kits.length, 5);
  assert.deepEqual(result.violations, []);
});

test('checkMonorepoArchitecture detects boundary, cycle, metadata, license, bundle, and doc violations', () => {
  const fixture = mkdtempSync(join(tmpdir(), 'linear-kits-arch-'));
  try {
    writeFileSync(join(fixture, 'LICENSE'), 'MIT License\n');
    writeFileSync(join(fixture, 'package.json'), JSON.stringify({ name: 'linear-kits', overrides: {} }));
    const kitDir = join(fixture, 'packages', 'alpha');
    mkdirSync(join(kitDir, 'src'), { recursive: true });
    mkdirSync(join(kitDir, 'dev-packs'), { recursive: true });
    writeFileSync(
      join(kitDir, 'package.json'),
      JSON.stringify({
        name: '@linearbits/alpha',
        version: '1.0.1',
        license: 'MIT',
        linearbits: { kind: 'lib', pack: false },
        files: ['LICENSE', 'README.md', 'dist'],
        exports: { '.': './dist/index.js' },
        repository: {
          type: 'git',
          url: 'git+https://github.com/LinearBits/linear-kits.git',
          directory: 'packages/alpha',
        },
        bugs: { url: 'https://github.com/LinearBits/linear-kits/issues' },
        dependencies: { foo: '1.0.0', bar: '1.0.0' },
        bundleDependencies: ['foo'],
        devDependencies: { '@linearbits/design': 'file:dev-packs/design.tgz' },
      }),
    );
    writeFileSync(join(kitDir, 'README.md'), 'See [missing](NO_SUCH_FILE.md).\n');
    writeFileSync(
      join(kitDir, 'src', 'a.ts'),
      "import './b';\nimport '@linearbits/beta';\nimport '@/shell/bad';\n",
    );
    writeFileSync(join(kitDir, 'src', 'b.ts'), "import './a';\n");
    const betaDir = join(fixture, 'packages', 'beta');
    mkdirSync(join(betaDir, 'src'), { recursive: true });
    writeFileSync(
      join(betaDir, 'package.json'),
      JSON.stringify({
        name: '@linearbits/beta',
        version: '1.0.1',
        license: 'MIT',
        linearbits: { kind: 'lib', pack: false },
        files: ['LICENSE', 'README.md', 'dist'],
        exports: { '.': './dist/index.js' },
        repository: {
          type: 'git',
          url: 'git+https://github.com/LinearBits/linear-kits.git',
          directory: 'packages/beta',
        },
        bugs: { url: 'https://github.com/LinearBits/linear-kits/issues' },
      }),
    );
    writeFileSync(join(betaDir, 'LICENSE'), 'MIT License\n');
    writeFileSync(join(betaDir, 'src', 'index.ts'), 'export const beta = true;\n');

    const { violations } = checkMonorepoArchitecture(fixture);
    assert.ok(violations.some((v) => v.includes('[deps]')), 'expected local file dep violation');
    assert.ok(violations.some((v) => v.includes('[layout]')), 'expected local dev-packs violation');
    assert.ok(violations.some((v) => v.includes('[license]')), 'expected missing LICENSE violation');
    assert.ok(violations.some((v) => v.includes('[bundle]')), 'expected bundleDependencies violation');
    assert.ok(violations.some((v) => v.includes('[docs]')), 'expected broken doc link violation');
    assert.ok(violations.some((v) => v.includes('[cross-kit]')), 'expected cross-kit violation');
    assert.ok(violations.some((v) => v.includes('[host-leak]')), 'expected host-leak violation');
    assert.ok(violations.some((v) => v.includes('[cycle]')), 'expected circular import violation');
  } finally {
    rmSync(fixture, { recursive: true, force: true });
  }
});
