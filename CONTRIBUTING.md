# Contributing to LinearBits Kits

Thank you for helping improve the LinearBits interactive UI, editor, and learning kits. Every package under `packages/*` is an independently versioned, MIT-licensed `@linearbits/*` library pinned in `linear-bits/packs/libs/`.

## Quick setup

1. Fork the repository and branch from `development` (or `main`).
2. Install Node.js `24.19.0` or later (see `.nvmrc`).
3. Install dependencies at the repository root:
   ```bash
   npx --yes npm@12.2.3 ci --legacy-peer-deps
   ```
   > Note: `npm 11.17` can loop while resolving `@linearbits/draft-editor`'s bundled overrides; use `npm@12.2.3` (also installed locally at `node_modules/.bin/npm`).
4. Edit sources under `packages/<slug>/src/`.
5. Run verification for the package you changed or the entire monorepo:
   - Single kit: `npm run typecheck -w @linearbits/<slug> && npm test -w @linearbits/<slug> && npm run build -w @linearbits/<slug>`
   - Full monorepo: `npm run check`
   - Pack tarballs & verify bundled Draft.js resolutions: `npm run pack:tarballs`
   - Local catalog & API docs preview: `npm run preview`

## Ground rules

- Keep all packages pure, host-agnostic libraries (`linearbits.kind = "lib"`, `linearbits.pack = false`): never import host internals (`@/`, `@erp/`, `@job/`, `@linearbits/web`).
- Keep packages isolated: never import across sibling `packages/*` workspaces and never commit per-package `dev-packs/` or `package-lock.json` files.
- Keep package `LICENSE` files identical to the root MIT `LICENSE`, keep `repository.directory` aligned with `packages/<slug>`, and keep `package-lock.json` versions synced with each `packages/<slug>/package.json`. `npm run arch` enforces all of these rules.
- For `@linearbits/draft-editor`, keep every runtime dependency in `bundleDependencies` and keep root `overrides` pinned to the audited `immutable` and `linkify-it` releases so downstream consumers do not need application-level overrides.

## License of contributions

By submitting a contribution you agree that it is licensed under the [MIT License](LICENSE), the license of this repository.

## Conduct and security

Everyone taking part follows the [Code of Conduct](CODE_OF_CONDUCT.md). Report security problems privately as described in [SECURITY.md](SECURITY.md), not in a public issue.
