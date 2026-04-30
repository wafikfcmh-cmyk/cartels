#!/bin/bash

set -e

PORT=${1:-8095}
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

cd "$DIR"

echo "============================================================"
echo "  CARTEL INTERACTIF — Démarrage local"
echo "============================================================"
echo ""
echo "  ▶ Kiosque      : http://localhost:$PORT/"
echo "  ▶ Back-office  : http://localhost:$PORT/admin/"
echo "    (mot de passe : cartel-admin)"
echo ""
echo "  Variante Docker : docker compose up --build"
echo "============================================================"
echo ""

python3 server/server.py "$PORT"
