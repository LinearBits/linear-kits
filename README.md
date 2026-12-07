<div align="center">

# LinearBits Kits

**MIT-licensed interactive UI, editor, 3D diorama, and learning-engine libraries in one npm workspaces monorepo — Block Editor, Draft Editor, Code Puzzle, 3D Rooms, and TypeAlong.**

[![License: MIT](https://img.shields.io/badge/license-MIT-2563eb)](LICENSE)
![5 kits](https://img.shields.io/badge/kits-5-0ea5e9)
![Node 24.19+](https://img.shields.io/badge/node-%3E%3D24.19.0-16a5e9)

[Packages](#packages) · [Quick Start](#quick-start) · [Workspace Commands](#workspace-commands) · [Repository Architecture](#repository-architecture) · [Contributing](CONTRIBUTING.md)

</div>

## Packages

Each directory under `packages/` is an independently versioned, MIT-licensed `@linearbits/*` library (`linearbits.kind = "lib"`) with zero application-shell dependencies.

| Kit | Package | Version | Runtime | Source |
| --- | --- | --- | --- | --- |
| **Block Editor** | `@linearbits/block-editor` | `1.0.1` | React 18/19 | [`packages/block-editor`](packages/block-editor/README.md) |
| **Code Puzzle** | `@linearbits/code-puzzle` | `1.0.1` | React 18/19 + Pure TS (`./code`) | [`packages/code-puzzle`](packages/code-puzzle/README.md) |
| **Draft Editor** | `@linearbits/draft-editor` | `1.0.1` | React 18/19 (bundled Draft.js) | [`packages/draft-editor`](packages/draft-editor/README.md) |
| **3D Rooms** | `@linearbits/rooms-3d` | `1.0.1` | React Three Fiber / Three.js | [`packages/rooms-3d`](packages/rooms-3d/README.md) |
| **TypeAlong** | `@linearbits/typealong` | `1.0.1` | Pure TypeScript (Web / Node / RN) | [`packages/typealong`](packages/typealong/README.md) |

## Quick Start

```bash
git clone https://github.com/LinearBits/linear-kits.git
cd linear-kits
npx --yes npm@12.2.3 ci --legacy-peer-deps
```

> **Note:** Use `npm@12.2.3` (also installed locally at `node_modules/.bin/npm`) on fresh checkouts. `npm 11.17` can loop while resolving `@linearbits/draft-editor`'s bundled overrides.

Run the full verification suite (architecture gates, TypeScript checks, monorepo & package unit tests, ESM builds, and static catalog hub):

```bash
npm run check
```

Build and browse the static catalog & API reference hub locally at `http://127.0.0.1:4173/`:

```bash
npm run preview
```

## Workspace Commands

Run commands across the whole monorepo from the root, or scope any command to one package with `-w @linearbits/<slug>`:

| Command | What it runs |
| --- | --- |
| `npm run arch` | Enforces package metadata, `linearbits.kind = "lib"`, MIT `LICENSE` parity, lockfile version parity, root `overrides` for bundled Draft.js deps, zero cross-kit imports, zero host-internal leaks, and zero circular imports (`scripts/check-arch.mjs`). |
| `npm run typecheck` | Runs `tsc --noEmit` across every kit workspace. |
| `npm test` | Runs monorepo tooling tests (`node --test test/*.test.mjs`) followed by every kit's Vitest suite. |
| `npm run build` | Compiles ESM JS, `.d.ts` declarations, explicit `.js` import extensions, and CSS assets into each package's `dist/`. |
| `npm run pages:build` | Generates the static catalog & per-kit API/exports documentation hub in `preview/`. |
| `npm run preview` | Builds and serves the catalog hub locally at `http://127.0.0.1:4173/`. |
| `npm run pack:tarballs` | Builds, verifies bundled Draft.js runtime resolutions, and packs all `@linearbits/*.tgz` tarballs (pass `-- --out <dir>` and/or `-- --only <slug,...>`, used by `linear-bits`'s `npm run workspace:sync`). |
| `npm run check` | Runs `arch`, `typecheck`, `test`, `build`, and `pages:build` end to end. |

### Single-kit examples

```bash
npm run typecheck -w @linearbits/block-editor
npm test -w @linearbits/typealong
npm run build -w @linearbits/rooms-3d
npm run pack:tarballs -- --only draft-editor
```

## Repository Architecture

```text
linear-kits/
├── packages/
│   ├── block-editor/   # @linearbits/block-editor (Notion-style React block editor)
│   ├── code-puzzle/    # @linearbits/code-puzzle (drag-and-drop code reassembly puzzle)
│   ├── draft-editor/   # @linearbits/draft-editor (Draft.js notes editor w/ bundled runtime)
│   ├── rooms-3d/       # @linearbits/rooms-3d (Pooled-WebGL R3F 3D Memory Palace engine)
│   └── typealong/      # @linearbits/typealong (zero-dep code-typing practice engine)
├── dev-packs/          # Vendored @linearbits/design tarball (synced from linear-bits)
├── scripts/
│   ├── lib/
│   │   ├── arch-checks.mjs
│   │   ├── cli-helpers.mjs
│   │   └── preview-html.mjs
│   ├── add-import-extensions.mjs
│   ├── check-arch.mjs
│   ├── pack-tarballs.mjs
│   └── preview-hub.mjs
├── test/
│   └── monorepo.test.mjs
└── tsconfig.base.json
```

### Integration with `linear-bits` and `linearbits-mobile`

`linear-bits` registers this repository in `scripts/workspace/manifest.json` under `id: "linear-kits"` with `packWorkspaces` covering all five packages pinned under `packs/libs/`. From the sibling `linear-bits` checkout:

```bash
npm run workspace:sync -- --only linear-kits
npm run workspace:verify -- --only linear-kits --check-sync
```

`linearbits-mobile/learn` compiles pure TypeScript typing rules directly from `../../linear-kits/packages/typealong/src`.

## License

Licensed under the [MIT License](LICENSE).
