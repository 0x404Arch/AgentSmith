'use strict';

// Runs on `npm publish` (prepublishOnly). Fails the publish if the package
// would ship without a complete set of platform binaries.

const fs = require('fs');
const path = require('path');
const { PLATFORM_BINARIES } = require('../lib/resolve');

const pkgDir = path.join(__dirname, '..');
const pkg = require(path.join(pkgDir, 'package.json'));
const vendorDir = path.join(pkgDir, 'vendor');
const manifestPath = path.join(vendorDir, 'manifest.json');

const problems = [];

function check(condition, message) {
  if (!condition) {
    problems.push(message);
  }
}

check(fs.existsSync(path.join(pkgDir, pkg.bin.agentsmith)), `missing bin entry point: ${pkg.bin.agentsmith}`);
check(fs.existsSync(path.join(pkgDir, 'LICENSE')), 'missing LICENSE');
check(fs.existsSync(path.join(pkgDir, 'README.md')), 'missing README.md');
check(fs.existsSync(manifestPath), 'missing vendor/manifest.json (run: npm run build:binaries)');

let totalBytes = 0;
for (const [npmTarget, filename] of Object.entries(PLATFORM_BINARIES)) {
  const filePath = path.join(vendorDir, filename);
  if (!fs.existsSync(filePath)) {
    problems.push(`missing binary for ${npmTarget}: vendor/${filename}`);
    continue;
  }
  const stat = fs.statSync(filePath);
  totalBytes += stat.size;
  if (npmTarget !== 'win32-x64' && npmTarget !== 'win32-arm64') {
    try {
      fs.accessSync(filePath, fs.constants.X_OK);
    } catch {
      problems.push(`binary is not executable: vendor/${filename}`);
    }
  }
}

if (fs.existsSync(manifestPath)) {
  try {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    check(manifest.package === pkg.name, `manifest package ${manifest.package} does not match ${pkg.name}`);
    check(manifest.version === pkg.version, `manifest version ${manifest.version} does not match ${pkg.version} (rebuild the binaries)`);
    for (const npmTarget of Object.keys(PLATFORM_BINARIES)) {
      check(Boolean(manifest.targets && manifest.targets[npmTarget]), `manifest is missing target ${npmTarget}`);
    }
  } catch (error) {
    problems.push(`vendor/manifest.json is not valid JSON: ${error.message}`);
  }
}

if (problems.length > 0) {
  process.stderr.write(`Cannot publish ${pkg.name}@${pkg.version}:\n`);
  for (const problem of problems) {
    process.stderr.write(`  - ${problem}\n`);
  }
  process.stderr.write('\nRun "npm run build:binaries" and try again.\n');
  process.exit(1);
}

process.stdout.write(
  `Package check passed for ${pkg.name}@${pkg.version}: ${Object.keys(PLATFORM_BINARIES).length} platform binaries, ` +
    `${(totalBytes / (1024 * 1024)).toFixed(1)} MiB uncompressed.\n`
);
