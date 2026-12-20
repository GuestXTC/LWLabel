// Single source for reading the production dependency license tree. Both the
// license gate and the attribution generator depend on the exact same scope:
// the shipped app, the MCP sidecar and the REST server, each with the workspace
// packages it bundles. Named filters keep the scope to the shipped packages.
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

// The root package name comes from package.json instead of a literal: an
// earlier workspace rename left `--filter zplab...` matching nothing, so the
// app's 64 production packages silently fell out of the tree while every gate
// still passed on the remaining two workspace packages.
const ROOT_PKG = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));
const ROOT_NAME = ROOT_PKG.name;

// --no-optional drops packages reached only through optional edges, such as the native canvas backend that differs per platform.
const LICENSES_CMD = `pnpm licenses list --prod --no-optional --json --filter ${ROOT_NAME}... --filter @lwlabel/mcp-server... --filter @lwlabel/server...`;

// Returns pnpm's grouped output: { [spdxId]: Array<{name, versions, paths,
// license, author, homepage, description}> }. Fails closed (exit 2) if the
// list can't be read or is empty, so neither tool ever silently checks nothing.
export function readProdLicenses() {
  let raw;
  try {
    // maxBuffer well above the current ~20 KB so a growing tree can't hit the
    // 1 MB default and turn a license read into an ENOBUFS crash.
    raw = execSync(LICENSES_CMD, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  } catch (e) {
    console.error(`Could not read \`${LICENSES_CMD}\`:`, e.message);
    process.exit(2);
  }
  let byLicense;
  try {
    byLicense = JSON.parse(raw);
  } catch (e) {
    console.error(`\`${LICENSES_CMD}\` did not return valid JSON:`, e.message);
    process.exit(2);
  }
  if (!byLicense || typeof byLicense !== 'object' || Array.isArray(byLicense)) {
    console.error(`\`${LICENSES_CMD}\` did not return a JSON object.`);
    process.exit(2);
  }
  const total = Object.values(byLicense).reduce((n, list) => n + (Array.isArray(list) ? list.length : 0), 0);
  if (total === 0) {
    console.error(`\`${LICENSES_CMD}\` returned no packages; refusing to pass a check that inspected nothing.`);
    process.exit(2);
  }
  // Name-based filters fail silently when a package is renamed, so prove the
  // scope really covers the app: every declared external production dependency
  // of the root package must be in the tree. Workspace links (@lwlabel/*,
  // "workspace:*") are private and never listed, so they are skipped. Without
  // this, the gates would keep passing on a partial tree and the generated
  // attribution would quietly drop shipped code.
  const declared = Object.entries(ROOT_PKG.dependencies ?? {})
    .filter(([, spec]) => !String(spec).startsWith('workspace:'))
    .map(([name]) => name);
  const seen = new Set(Object.values(byLicense).flat().map((entry) => entry?.name));
  const missing = declared.filter((name) => !seen.has(name));
  if (missing.length > 0) {
    console.error(
      `\`${LICENSES_CMD}\` is missing declared production dependencies of ${ROOT_NAME}: ${missing.join(', ')}. ` +
        'The --filter names in scripts/lib/pnpm-licenses.mjs no longer match the workspace.',
    );
    process.exit(2);
  }
  return byLicense;
}