#!/usr/bin/env bash
# Start the full stack with Docker Compose.
set -euo pipefail

if ! command -v docker >/dev/null 2>&1; then
    echo "Docker is required: https://docs.docker.com/get-docker/" >&2
    exit 1
fi

if ! docker compose version >/dev/null 2>&1; then
    echo "The Docker Compose plugin is required: https://docs.docker.com/compose/install/" >&2
    exit 1
fi

if [ ! -f backend/.env ]; then
    echo "Creating backend/.env from the example. Set SECRET_KEY before deploying."
    cp .env.example backend/.env
fi

docker compose up -d --build

cat <<'MSG'

Hektar is starting.

  Frontend   http://localhost:5173
  API        http://localhost:8000
  API docs   http://localhost:8000/docs

  Logs       docker compose logs -f
  Stop       docker compose down

MSG
