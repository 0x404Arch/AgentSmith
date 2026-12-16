# @agentsmith-dev/cli

Agent-first developer toolkit. **Tools execute. Agents orchestrate.**

This npm package wraps the AgentSmith Go CLI and ships prebuilt binaries for macOS, Linux, and Windows, so no Go toolchain or network access is needed at install time.

## Install

```bash
# one-off
npx @agentsmith-dev/cli --help

# global
npm install -g @agentsmith-dev/cli
agentsmith --version

# as a project dev dependency
npm install --save-dev @agentsmith-dev/cli
npx agentsmith prompt-linter lint prompt.md --format json
```

Requires Node.js 16.14 or newer.

## Usage

```bash
as prompt-linter lint prompt.md --format json
as prompt-linter compress prompt.md --format json
as prompt-linter scan . --format json
as prompt-linter evaluate prompt.md --cases cases.json --format json
as prompt-linter optimize prompt.md --model gpt-4o-mini --api-key-env OPENAI_API_KEY
```

> `agentsmith` is an alias for `as`. Can use both.

All commands accept `--stdin`. Result payloads go to stdout as a versioned JSON envelope (`schema_version`), operational errors go to stderr.

### Exit codes

| Code | Meaning |
| ---- | ------- |
| `0` | success |
| `1` | lint errors or failed evaluation assertions |
| `2` | invalid arguments, I/O failure, or provider/runtime error |

### Credentials

`optimize` reads the API key from an environment variable (`OPENAI_API_KEY` by default, configurable with `--api-key-env`). Keys are never written to output. `scan` is local-only and only inspects file names and extensions.

## Supported platforms

| OS | Architectures |
| --- | --- |
| macOS | arm64, x64 |
| Linux | arm64, x64 |
| Windows | arm64, x64 |

The correct binary is selected at runtime from `vendor/` and executed as a child process; the `agentsmith` shim forwards arguments, stdio, signals, and the exit code.

Other platforms (for example FreeBSD or 32-bit ARM) are not bundled. Install from source instead:

```bash
git clone https://github.com/0x404Arch/AgentSmith.git && cd agentsmith
go build -o ./bin/as ./cmd/as
```

## Environment variables

| Variable | Purpose |
| -------- | ------- |
| `AGENTSMITH_BINARY_PATH` | Run an existing binary instead of the bundled one (useful for local builds and CI). |
| `OPENAI_API_KEY` (or the variable named by `--api-key-env`) | Credential for `optimize`. |

## Troubleshooting

**"AgentSmith binary is missing"** — the package was installed without its `vendor/` directory, typically from a git checkout. Run `npm rebuild @agentsmith-dev/cli`, or point `AGENTSMITH_BINARY_PATH` at a binary you built.

**"does not ship a binary for …"** — your OS/architecture is not among the prebuilt targets. Build from source.

**Wrong binary picked up** — set `AGENTSMITH_BINARY_PATH` to the exact executable you want; it always wins.

## Package contents

`vendor/` contains six static Go binaries and a `manifest.json` with their SHA-256 hashes and byte sizes. The npm tarball is roughly 25–35 MB; installed size is about 3× the compressed tarball.

## Publishing (maintainers)

The package is published from this directory:

```bash
# from the repository root
make npm-binaries        # cross-compile all six targets into adapters/npm/vendor
cd adapters/npm
npm test                 # wrapper + resolution tests (needs Go)
npm pack --dry-run       # inspect the tarball contents
npm publish              # prepublishOnly runs scripts/verify-package.js
```

`prepublishOnly` refuses to publish when a platform binary, the manifest, the version match, or the executable bit is missing.

Before the first publish:

1. Create/own the `@agentsmith-dev` scope on npm (`npm login`, then `npm org create agentsmith-dev` or publish as a user scope).
2. Keep `package.json` `version` in sync with the project version; the Go build embeds it via `-ldflags` for `agentsmith --version`.
3. Optional: add `repository`, `homepage`, and `bugs` fields to `package.json` for the npm listing.
