import { MONOREPO_ROOT } from './lib/cli-helpers.mjs';
import { checkMonorepoArchitecture } from './lib/arch-checks.mjs';

const { kits, totalSourceFiles, violations } = checkMonorepoArchitecture(MONOREPO_ROOT);

if (violations.length > 0) {
  console.error(`linear-kits architecture violations (${violations.length}):`);
  for (const v of violations) console.error(`  - ${v}`);
  process.exit(1);
}

console.log(
  `linear-kits architecture check passed (${kits.length} kits, ${totalSourceFiles} source files, 0 boundary violations, 0 cycles).`,
);
