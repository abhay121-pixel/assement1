#!/usr/bin/env bash
set -e

export no_proxy=localhost,127.0.0.1
export NO_PROXY=localhost,127.0.0.1
unset http_proxy
unset https_proxy
unset HTTP_PROXY
unset HTTPS_PROXY

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
NODE_DIR="$ROOT/.tools/node-v20.18.0-darwin-arm64/bin"

if ! command -v node >/dev/null 2>&1; then
  if [ -x "$NODE_DIR/node" ]; then
    export PATH="$NODE_DIR:$PATH"
  else
    echo "Node.js not found. Install Node 20+ or run: ./scripts/setup-node.sh"
    exit 1
  fi
fi

cd "$ROOT"

if [ ! -d "node_modules" ]; then
  echo "Installing dependencies..."
  npm install
fi

echo "Starting Job Execution Platform..."
echo "  Backend:  http://localhost:3003"
echo "  Frontend: http://localhost:3000"
echo "  Worker:   running internally in backend"
echo ""
echo "Press Ctrl+C to stop all services."

trap 'kill 0' EXIT

npm run dev --workspace=@jep/backend &
npm run dev --workspace=@jep/frontend &

wait
