#!/usr/bin/env bash
#
# Cross-compiles the AgentSmith CLI into adapters/npm/vendor so the npm
# package is self-contained (no postinstall download).
#
# Usage:
#   bash adapters/npm/scripts/build-binaries.sh
#
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PKG_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
REPO_ROOT="$(cd "$PKG_DIR/../.." && pwd)"
VENDOR_DIR="$PKG_DIR/vendor"

cd "$REPO_ROOT"

if ! command -v go >/dev/null 2>&1; then
  echo "error: the Go toolchain is required to build the bundled binaries" >&2
  exit 1
fi
if ! command -v node >/dev/null 2>&1; then
  echo "error: node is required to generate vendor/manifest.json" >&2
  exit 1
fi

VERSION="$(node -p "require('$PKG_DIR/package.json').version")"
GO_VERSION="$(go version | awk '{print $3}')"

# npm platform/arch        GOOS      GOARCH    output suffix
TARGETS=(
  "darwin-x64         darwin    amd64   "
  "darwin-arm64       darwin    arm64   "
  "linux-x64          linux     amd64   "
  "linux-arm64        linux     arm64   "
  "win32-x64          windows   amd64   .exe"
  "win32-arm64        windows   arm64   .exe"
)

rm -rf "$VENDOR_DIR"
mkdir -p "$VENDOR_DIR"

for target in "${TARGETS[@]}"; do
  read -r npm_target goos goarch ext <<<"$target"
  out="$VENDOR_DIR/as_${goos}_${goarch}${ext}"
  echo "building $npm_target -> $(basename "$out")"
  CGO_ENABLED=0 GOOS="$goos" GOARCH="$goarch" go build \
    -trimpath \
    -buildvcs=false \
    -ldflags "-s -w -X agentsmith/internal/interfaces/cli.Version=$VERSION" \
    -o "$out" \
    ./cmd/as
  if [ -z "$ext" ]; then
    chmod 755 "$out"
  fi
done

node "$PKG_DIR/scripts/write-manifest.js" "$VENDOR_DIR" "$GO_VERSION"

echo
echo "Bundled binaries for $VERSION:"
ls -lh "$VENDOR_DIR"
