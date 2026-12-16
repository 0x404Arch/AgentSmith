'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { binaryName, findBinary, isExecutable, PLATFORM_BINARIES } = require('../lib/resolve');

const pkgDir = path.join(__dirname, '..');
const repoRoot = path.join(pkgDir, '..', '..');
const wrapper = path.join(pkgDir, 'bin', 'agentsmith.js');

let tmpDir;
let binaryPath;

test.before(() => {
  const go = spawnSync('go', ['version'], { encoding: 'utf8' });
  if (go.error || go.status !== 0) {
    return;
  }
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agentsmith-npm-'));
  binaryPath = path.join(tmpDir, process.platform === 'win32' ? 'as.exe' : 'as');
  execFileSync('go', ['build', '-o', binaryPath, './cmd/as'], { cwd: repoRoot, stdio: 'pipe' });
});

test.after(() => {
  if (tmpDir) {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

function requireBinary(t) {
  if (!binaryPath) {
    t.skip('Go toolchain not available');
    return null;
  }
  return binaryPath;
}

function baseEnv(extra = {}) {
  const env = { ...process.env };
  delete env.AGENTSMITH_BINARY_PATH;
  return { ...env, ...extra };
}

function runWrapper(args, env = {}) {
  return spawnSync(process.execPath, [wrapper, ...args], {
    encoding: 'utf8',
    env: baseEnv(env),
  });
}

test('maps npm platforms to bundled binary names', () => {
  assert.equal(binaryName('darwin', 'arm64'), 'as_darwin_arm64');
  assert.equal(binaryName('darwin', 'x64'), 'as_darwin_amd64');
  assert.equal(binaryName('linux', 'x64'), 'as_linux_amd64');
  assert.equal(binaryName('win32', 'arm64'), 'as_windows_arm64.exe');
  assert.equal(binaryName('linux', 'arm'), null);
  assert.equal(Object.keys(PLATFORM_BINARIES).length, 6);
});

test('resolves an explicit AGENTSMITH_BINARY_PATH', (t) => {
  const bin = requireBinary(t);
  if (!bin) return;
  const resolved = findBinary({ env: { AGENTSMITH_BINARY_PATH: bin } });
  assert.equal(resolved.path, bin);
  assert.equal(resolved.source, 'AGENTSMITH_BINARY_PATH');
});

test('rejects a missing AGENTSMITH_BINARY_PATH', () => {
  assert.throws(
    () => findBinary({ env: { AGENTSMITH_BINARY_PATH: path.join(pkgDir, 'does-not-exist') } }),
    /AGENTSMITH_BINARY_PATH points to a missing or non-executable file/
  );
});

test('reports unsupported platforms clearly', () => {
  assert.throws(
    () => findBinary({ platform: 'freebsd', arch: 'x64', env: {} }),
    /does not ship a binary for freebsd-x64/
  );
});

test('isExecutable rejects missing files', () => {
  assert.equal(isExecutable(path.join(pkgDir, 'nope')), false);
});

test('repairs a bundled binary that lost its executable bit', (t) => {
  const bin = requireBinary(t);
  if (!bin) return;
  if (process.platform === 'win32') {
    t.skip('POSIX permissions only');
    return;
  }

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agentsmith-vendor-'));
  try {
    const vendor = path.join(dir, 'vendor');
    fs.mkdirSync(vendor);
    const copied = path.join(vendor, binaryName());
    fs.copyFileSync(bin, copied);
    fs.chmodSync(copied, 0o644);

    const resolved = findBinary({ root: dir, env: {} });
    assert.equal(resolved.source, 'bundled');
    assert.equal(fs.statSync(copied).mode & 0o111, 0o111);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('wrapper runs the CLI and forwards --version', (t) => {
  const bin = requireBinary(t);
  if (!bin) return;
  const result = runWrapper(['--version'], { AGENTSMITH_BINARY_PATH: bin });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /^agentsmith \S+\n$/);
});

test('wrapper forwards exit code 2 for usage errors', (t) => {
  const bin = requireBinary(t);
  if (!bin) return;
  const result = runWrapper(['unknown-command'], { AGENTSMITH_BINARY_PATH: bin });
  assert.equal(result.status, 2);
  assert.match(result.stderr, /unknown root command/);
});

test('wrapper emits scan JSON on stdout', (t) => {
  const bin = requireBinary(t);
  if (!bin) return;
  const project = fs.mkdtempSync(path.join(os.tmpdir(), 'agentsmith-project-'));
  fs.writeFileSync(path.join(project, 'main.go'), 'package main\n');
  try {
    const result = runWrapper(['prompt-linter', 'scan', project, '--format', 'json'], {
      AGENTSMITH_BINARY_PATH: bin,
    });
    assert.equal(result.status, 0, result.stderr);
    const payload = JSON.parse(result.stdout);
    assert.equal(payload.capability, 'scan');
    assert.deepEqual(payload.languages, ['Go']);
  } finally {
    fs.rmSync(project, { recursive: true, force: true });
  }
});

test('wrapper fails with an actionable message when the binary is missing', () => {
  const result = runWrapper(['--version'], {
    AGENTSMITH_BINARY_PATH: path.join(pkgDir, 'missing-binary'),
  });
  assert.equal(result.status, 2);
  assert.match(result.stderr, /agentsmith: AGENTSMITH_BINARY_PATH points to a missing/);
});
