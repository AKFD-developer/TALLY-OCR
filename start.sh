#!/usr/bin/env bash
set -e

ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"

echo "Starting AKFD Tally ERP Backend (port 8000)..."
cd "$ROOT_DIR/backend"
if [ ! -d "venv" ]; then
  python3 -m venv venv
fi
source venv/bin/activate
pip install -q -r requirements.txt
[ ! -f .env ] && cp .env.example .env

uvicorn app.main:app --host 0.0.0.0 --port 8000 &
BACK_PID=$!

echo "Starting AKFD Tally ERP Frontend (port 3000)..."
cd "$ROOT_DIR/frontend"
if [ ! -d "node_modules" ]; then
  npm install
fi
npm run dev &
FRONT_PID=$!

trap "kill $BACK_PID $FRONT_PID 2>/dev/null || true" EXIT
echo "App running at http://localhost:3000 (Backend: http://localhost:8000)"
wait
