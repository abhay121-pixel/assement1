#!/usr/bin/env bash
set -e

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TOOLS="$ROOT/.tools"
ARCH="$(uname -m)"
NODE_VERSION="v20.18.0"

if [ "$ARCH" = "arm64" ]; then
  NODE_PKG="node-${NODE_VERSION}-darwin-arm64"
else
  NODE_PKG="node-${NODE_VERSION}-darwin-x64"
fi

mkdir -p "$TOOLS"
cd "$TOOLS"

if [ ! -d "$NODE_PKG" ]; then
  echo "Downloading Node.js ${NODE_VERSION} for ${ARCH}..."
  curl -fsSL "https://nodejs.org/dist/${NODE_VERSION}/${NODE_PKG}.tar.gz" -o node.tar.gz
  tar -xzf node.tar.gz
  rm node.tar.gz
fi

echo "Node.js installed at $TOOLS/$NODE_PKG/bin/node"
"$TOOLS/$NODE_PKG/bin/node" -v
