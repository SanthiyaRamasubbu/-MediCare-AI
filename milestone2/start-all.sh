#!/bin/bash
# Start AI-Healthcare Assistant Full Stack with Node.js Medication Reminders

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

echo "Starting AI-Healthcare Assistant..."

# Clean up any stale processes on 5000 and 5001 before starting
kill_port() {
  local port=$1
  local pids=$(lsof -ti :$port 2>/dev/null)
  if [ -n "$pids" ]; then
    echo "Stopping existing process on port $port (PID: $pids)..."
    kill -9 $pids 2>/dev/null || true
  fi
}

kill_port 5000
kill_port 5001
kill_port 5173

# 1. Start Flask API (port 5000)
echo "Starting Flask API on http://localhost:5000..."
"$PROJECT_DIR/.venv/bin/python" "$PROJECT_DIR/milestone2/backend/app.py" &
FLASK_PID=$!

# 2. Start Node.js Reminders & WebSocket service (port 5001)
echo "Starting Node.js Reminders Service on http://localhost:5001..."
cd "$PROJECT_DIR/milestone2/reminders-service" && node server.js &
NODE_PID=$!

trap "kill $FLASK_PID $NODE_PID 2>/dev/null || true" EXIT INT TERM

sleep 1

echo ""
echo "=========================================================="
echo " Services are live:"
echo "   - Flask Backend:           http://localhost:5000"
echo "   - Reminders (Node + WS):   http://localhost:5001"
echo "   - Frontend (Vite):         http://localhost:5173"
echo "=========================================================="
echo ""

# 3. Start Frontend
cd "$PROJECT_DIR/milestone2/frontend" && npm run dev
