#!/bin/bash
# run.sh - One-click Launcher for macOS / Linux

echo "Starting Kiro Claude SEO Proxy server..."

# Check if port 8080 is active
if lsof -Pi :8080 -sTCP:LISTEN -t >/dev/null ; then
    echo "[!] Port 8080 is already in use. Assuming proxy or another service is running."
    PROXY_PID=""
else
    echo "[+] Launching proxy.js in the background..."
    node proxy.js server 8080 > proxy_server.log 2>&1 &
    PROXY_PID=$!
    
    # Setup automatic cleanup on shell exit
    trap 'if [ -n "$PROXY_PID" ]; then kill $PROXY_PID 2>/dev/null; fi' EXIT
    
    echo "Waiting for proxy server to start..."
    sleep 2
fi

echo ""
echo "Launching Claude Code CLI..."
echo "========================================"
npx @anthropic-ai/claude-code "$@"
echo "========================================"
echo ""

if [ -n "$PROXY_PID" ]; then
    echo "Shutting down background Kiro Proxy server..."
    kill $PROXY_PID 2>/dev/null
fi
echo "Done!"
