# Architecture

AgentSmith follows **Tools execute. Agents orchestrate.** The five modules are independently invoked. No module implicitly plans a workflow or calls another module.

- `lint`: deterministic diagnostics; no model/network dependency.
- `optimize`: explicit external model call through a provider interface.
- `compress`: conservative deterministic transformation and rough token estimate.
- `scan`: local repository metadata inventory; no source upload.
- `evaluate`: deterministic assertions against a prompt and JSON test cases.

The CLI is an adapter. Domain/result types do not depend on CLI parsing. Provider and filesystem operations are isolated from the core capability logic.

## Operational contracts

- Prefer `--format json` for agent callers.
- stdout contains result payloads; stderr contains operational errors.
- Exit code 0 means success, 1 means lint errors/evaluation failures, 2 means usage or runtime failure.
- `optimize` transmits prompt text to the configured endpoint; do not use with sensitive prompts unless provider handling is approved.
- `scan` only reads repository metadata and selected manifest names; it does not parse or upload source contents.
