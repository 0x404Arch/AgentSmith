# AgentSmith

Agent-first developer toolkit. **Tools execute. Agents orchestrate.**

This repository contains working implementations of five independently invocable capabilities:

- `lint`: deterministic prompt diagnostics.
- `optimize`: prompt rewriting through an OpenAI-compatible chat-completions endpoint.
- `compress`: deterministic whitespace/redundancy compression and token estimation.
- `scan`: local repository inventory and technology detection (metadata only; file contents are not uploaded).
- `evaluate`: repeatable prompt checks using JSON test cases and assertions.

## Install

From npm (prebuilt binaries for macOS, Linux, and Windows):

```bash
npm install -g @agentsmith-dev/cli
agentsmith --version
# or without installing
npx @agentsmith-dev/cli prompt-linter scan . --format json
```

The npm package installs the commands `agentsmith` and `as`; a source build produces `as`. All accept the same arguments. Maintainer notes for the wrapper live in [`adapters/npm/README.md`](adapters/npm/README.md).

From source (requires Go 1.22+):

```bash
go test ./...
go build -o ./bin/as ./cmd/as
```

## Build and test

```bash
go test ./...
go build -o ./bin/as ./cmd/as
```

## Commands

```bash
as prompt-linter lint prompt.md --format json
as prompt-linter optimize prompt.md --model MODEL --endpoint https://api.example.com/v1 --api-key-env OPENAI_API_KEY
as prompt-linter compress prompt.md --format json
as prompt-linter scan . --format json
as prompt-linter evaluate prompt.md --cases examples/evaluation/cases.json --format json
as --version
```

All commands accept `--stdin` where applicable. Output goes to stdout; operational errors go to stderr.

### Optimize provider configuration

`optimize` requires an OpenAI-compatible chat-completions endpoint and an API key environment variable. Defaults:
- endpoint: `https://api.openai.com/v1`
- model: `gpt-4o-mini`
- API key environment variable: `OPENAI_API_KEY`

Example:

```bash
export OPENAI_API_KEY=...
as prompt-linter optimize prompt.md --model gpt-4o-mini
```

Use a compatible local endpoint by passing `--endpoint` and `--api-key-env` (some local providers do not require a key; set the env var to a non-empty placeholder if required by the CLI).

## JSON contract

Each capability emits a versioned result envelope with `schema_version`. Avoid parsing human-readable text output in agents; prefer `--format json`.

## Exit codes

- `0`: command completed successfully.
- `1`: command completed but reported lint errors or failed evaluation assertions.
- `2`: invalid arguments, input/output failure, or provider/runtime error.

## Security and operational notes

- `scan` is local-only and reads file names and selected manifest files for technology detection. It does not send repository data anywhere.
- `optimize` sends the prompt to the configured model provider. Review provider privacy and retention terms before use.
- API keys are read from environment variables and are never included in output.
- The scanner skips common generated/vendor directories and caps traversal depth and file count.
- The compressor is intentionally conservative; it does not claim semantic equivalence. Review compressed prompts before production use.

## Layout

```text
cmd/as/                 CLI entry point
internal/domain/        Shared domain types
internal/modules/       lint, optimize, compress, scan, evaluate
internal/interfaces/    CLI and output serializers
adapters/npm/           npm package wrapper (@agentsmith-dev/cli)
examples/               Sample prompt and evaluation cases
docs/                   Architecture notes
```
