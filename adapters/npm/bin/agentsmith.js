#!/usr/bin/env node
'use strict';

const { spawn } = require('child_process');
const { findBinary } = require('../lib/resolve');

// Conventional shell exit codes for signals, used when the child is killed.
const SIGNAL_EXIT_CODES = {
  SIGHUP: 129,
  SIGINT: 130,
  SIGQUIT: 131,
  SIGTERM: 143,
};

function fail(message) {
  process.stderr.write(`agentsmith: ${message}\n`);
  process.exitCode = 2;
}

function main() {
  let resolved;
  try {
    resolved = findBinary();
  } catch (error) {
    fail(error.message);
    return;
  }

  let child;
  try {
    child = spawn(resolved.path, process.argv.slice(2), {
      stdio: 'inherit',
      windowsHide: false,
    });
  } catch (error) {
    fail(`could not launch ${resolved.path}: ${error.message}`);
    return;
  }

  // Forward termination signals so Ctrl-C behaves like the native binary.
  for (const signal of Object.keys(SIGNAL_EXIT_CODES)) {
    process.on(signal, () => {
      try {
        child.kill(signal);
      } catch {
        // The child already exited; nothing to forward.
      }
    });
  }

  child.on('error', (error) => {
    fail(`could not launch ${resolved.path}: ${error.message}`);
  });

  child.on('exit', (code, signal) => {
    if (signal) {
      process.exitCode = SIGNAL_EXIT_CODES[signal] || 1;
      return;
    }
    process.exitCode = typeof code === 'number' ? code : 1;
  });
}

main();
