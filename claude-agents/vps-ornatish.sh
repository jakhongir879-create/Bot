#!/usr/bin/env bash
# Ubuntu VPS ga bir marta o'rnatish:  bash vps-ornatish.sh
set -e
if ! command -v docker >/dev/null; then
  curl -fsSL https://get.docker.com | sh
fi
[ -f .env ] || { cp .env.example .env; echo ">>> .env yaratildi. 'nano .env' bilan API kalitni yozing va qayta ishga tushiring."; exit 0; }
mkdir -p data
docker compose run --rm agents python main.py check
docker compose up -d --build
echo ">>> Agentlar ishlayapti. Loglar: docker compose logs -f"
