#!/bin/bash
# Double-click to run SplitFair. Everything it needs is set up automatically,
# then the app opens in the browser at http://localhost:5000.
APP="$(cd "$(dirname "$0")/.." && pwd)"
NODE_VERSION="v22.12.0"
cd "$APP/server" || exit 1
clear
echo "SplitFair is starting. Keep this window open while you use the app."
echo

# 1. Node.js: use the one on this computer, or download a private copy once.
if [ -x "$APP/runtime/node/bin/node" ]; then
  export PATH="$APP/runtime/node/bin:$PATH"
elif ! command -v node >/dev/null 2>&1 || [ "$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)" -lt 18 ]; then
  case "$(uname -s)-$(uname -m)" in
    Darwin-arm64) PLATFORM="darwin-arm64" ;;
    Darwin-*)     PLATFORM="darwin-x64" ;;
    Linux-*)      PLATFORM="linux-x64" ;;
  esac
  echo "First run: downloading Node.js (about 45 MB, once only)..."
  mkdir -p "$APP/runtime"
  if ! curl -fL --progress-bar "https://nodejs.org/dist/$NODE_VERSION/node-$NODE_VERSION-$PLATFORM.tar.gz" -o "$APP/runtime/node.tar.gz"; then
    echo "The download failed. Check the internet connection and double-click again."
    read -r -p "Press Enter to close."; exit 1
  fi
  tar -xzf "$APP/runtime/node.tar.gz" -C "$APP/runtime" && rm "$APP/runtime/node.tar.gz"
  mv "$APP/runtime/node-$NODE_VERSION-$PLATFORM" "$APP/runtime/node"
  export PATH="$APP/runtime/node/bin:$PATH"
fi

# 2. Server libraries (already included; reinstalled only if missing).
if [ ! -d node_modules ]; then
  echo "Installing the server libraries..."
  npm install --omit=dev --no-audit --no-fund || { read -r -p "Install failed. Press Enter to close."; exit 1; }
fi

# 3. Stop a copy of SplitFair that is still running, so the new settings are used.
OLD="$(lsof -ti tcp:5000 -sTCP:LISTEN 2>/dev/null)"
if [ -n "$OLD" ]; then
  echo "Stopping the copy of SplitFair that was already running..."
  kill $OLD 2>/dev/null; sleep 3
fi
if grep -q '^ANTHROPIC_API_KEY=sk-ant-' .env 2>/dev/null; then echo "Claude API key found: any receipt can be read."; else echo "No Claude API key: demo mode (sample receipts only)."; fi

# 4. Open the browser as soon as the app answers.
( for i in $(seq 1 150); do
    if curl -s -o /dev/null http://localhost:5000; then open "http://localhost:5000" 2>/dev/null; exit 0; fi
    sleep 2
  done ) &

echo "The first run also downloads the database (about 70 MB), so it can take a minute."
echo "Sign in with  yousef@splitfair.bh  /  SplitFair2026"
echo "To stop SplitFair, close this window."
echo
node src/server.js --demo
read -r -p "SplitFair stopped. Press Enter to close."
