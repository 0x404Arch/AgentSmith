'use strict';

const fs = require('fs');
const path = require('path');

// Maps Node's `${process.platform}-${process.arch}` to the bundled Go binary.
// Keep in sync with scripts/build-binaries.sh and scripts/verify-package.js.
const PLATFORM_BINARIES = {
  'darwin-x64': 'as_darwin_amd64',
  'darwin-arm64': 'as_darwin_arm64',
  'linux-x64': 'as_linux_amd64',
  'linux-arm64': 'as_linux_arm64',
  'win32-x64': 'as_windows_amd64.exe',
  'win32-arm64': 'as_windows_arm64.exe',
};

const SUPPORTED_PLATFORMS = Object.keys(PLATFORM_BINARIES);

class BinaryNotFoundError extends Error {
  constructor(message, details) {
    super(message);
    this.name = 'BinaryNotFoundError';
    this.details = details;
  }
}

function binaryName(platform = process.platform, arch = process.arch) {
  return PLATFORM_BINARIES[`${platform}-${arch}`] || null;
}

function isExecutable(filePath) {
  try {
    if (!fs.statSync(filePath).isFile()) {
      return false;
    }
    fs.accessSync(filePath, fs.constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

// npm tarballs do not always preserve the executable bit; repair it when the
// bundled binary exists but is not runnable.
function tryMakeExecutable(filePath) {
  try {
    if (!fs.statSync(filePath).isFile()) {
      return false;
    }
    fs.chmodSync(filePath, 0o755);
    return isExecutable(filePath);
  } catch {
    return false;
  }
}

/**
 * Locate the AgentSmith binary for the current (or requested) platform.
 *
 * Resolution order:
 *   1. AGENTSMITH_BINARY_PATH environment variable.
 *   2. The platform binary bundled in vendor/.
 *   3. A host build in vendor/ (npm run build:binaries on one platform only).
 *   4. A developer build in <repo>/bin (running from a checkout).
 */
function findBinary(options = {}) {
  const platform = options.platform || process.platform;
  const arch = options.arch || process.arch;
  const root = options.root || path.join(__dirname, '..');
  const env = options.env || process.env;

  const override = env.AGENTSMITH_BINARY_PATH;
  if (override) {
    const resolved = path.resolve(override);
    if (!isExecutable(resolved)) {
      throw new BinaryNotFoundError(
        `AGENTSMITH_BINARY_PATH points to a missing or non-executable file: ${resolved}`,
        { platform, arch, path: resolved, source: 'AGENTSMITH_BINARY_PATH' }
      );
    }
    return { path: resolved, source: 'AGENTSMITH_BINARY_PATH' };
  }

  const exeName = platform === 'win32' ? 'as.exe' : 'as';
  const name = binaryName(platform, arch);
  const candidates = [];
  if (name) {
    candidates.push({ path: path.join(root, 'vendor', name), source: 'bundled' });
  }
  candidates.push({ path: path.join(root, 'vendor', exeName), source: 'bundled-host' });
  candidates.push({ path: path.join(root, '..', '..', 'bin', exeName), source: 'repo-build' });

  for (const candidate of candidates) {
    if (isExecutable(candidate.path) || tryMakeExecutable(candidate.path)) {
      return candidate;
    }
  }

  const details = { platform, arch, expected: name, supported: SUPPORTED_PLATFORMS };
  if (!name) {
    throw new BinaryNotFoundError(
      `AgentSmith does not ship a binary for ${platform}-${arch}.\n` +
        `Supported platforms: ${SUPPORTED_PLATFORMS.join(', ')}.\n` +
        'Build from source instead: go build -o ./bin/as ./cmd/as',
      details
    );
  }

  throw new BinaryNotFoundError(
    `AgentSmith binary is missing (expected ${path.join(root, 'vendor', name)}).\n` +
      'This usually means the package was installed without its binaries, for example from a git checkout.\n' +
      'Reinstall with "npm rebuild @agentsmith-dev/cli", or build from source: go build -o ./bin/as ./cmd/as',
    details
  );
}

module.exports = {
  PLATFORM_BINARIES,
  SUPPORTED_PLATFORMS,
  BinaryNotFoundError,
  binaryName,
  findBinary,
  isExecutable,
};
