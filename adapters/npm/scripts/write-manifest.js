'use strict';

// Generates vendor/manifest.json describing the bundled binaries.
// Invoked by scripts/build-binaries.sh: node write-manifest.js <vendor-dir> <go-version>

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const vendorDir = process.argv[2];
const goVersion = process.argv[3] || 'unknown';
if (!vendorDir) {
  console.error('usage: node write-manifest.js <vendor-dir> [go-version]');
  process.exit(1);
}

const pkg = require(path.join(__dirname, '..', 'package.json'));

function npmTargetFromFilename(filename) {
  const match = /^as_(darwin|linux|windows)_(amd64|arm64)(\.exe)?$/.exec(filename);
  if (!match) {
    return null;
  }
  const platform = match[1] === 'windows' ? 'win32' : match[1];
  const arch = match[2] === 'amd64' ? 'x64' : 'arm64';
  return `${platform}-${arch}`;
}

const targets = {};
for (const filename of fs.readdirSync(vendorDir).sort()) {
  if (filename === 'manifest.json' || filename.startsWith('.')) {
    continue;
  }
  const npmTarget = npmTargetFromFilename(filename);
  if (!npmTarget) {
    continue;
  }
  const contents = fs.readFileSync(path.join(vendorDir, filename));
  targets[npmTarget] = {
    file: filename,
    bytes: contents.length,
    sha256: crypto.createHash('sha256').update(contents).digest('hex'),
  };
}

const manifest = {
  package: pkg.name,
  version: pkg.version,
  generated_by: `scripts/build-binaries.sh (${goVersion})`,
  targets,
};

fs.writeFileSync(path.join(vendorDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
console.log(`wrote vendor/manifest.json for ${pkg.name}@${pkg.version} (${Object.keys(targets).length} targets)`);
