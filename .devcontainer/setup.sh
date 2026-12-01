#!/usr/bin/env bash
set -e
cd "$(dirname "$0")/.."

echo "📦 Paketlar o'rnatilmoqda..."
npm run install:all

# backend/.env — Codespaces secrets bo'lsa shundan, bo'lmasa .env.example dan
ENV=backend/.env
if [ ! -f "$ENV" ]; then
  cp backend/.env.example "$ENV"
  set_var() { # nomi qiymati
    if [ -n "${!1}" ]; then
      sed -i "s|^$1=.*|$1=\"${!1}\"|" "$ENV"
    fi
  }
  for v in DATABASE_URL BOT_TOKEN OWNER_IDS ADMIN_PASSWORD JWT_SECRET; do set_var "$v"; done
  # Codespaces tashqi manzili (Telegram Mini App uchun)
  if [ -n "$CODESPACE_NAME" ]; then
    sed -i "s|^WEBAPP_URL=.*|WEBAPP_URL=\"https://${CODESPACE_NAME}-4000.${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN:-app.github.dev}\"|" "$ENV"
  fi
  echo "📝 backend/.env yaratildi"
fi

echo "🔧 Prisma client..."
npx --prefix backend prisma generate --schema backend/prisma/schema.prisma

echo "🏗️  Dashboard build..."
npm run build

if grep -q "ep-xxxx" "$ENV" || grep -q "AAxxxx" "$ENV"; then
  echo ""
  echo "⚠️  backend/.env ichida DATABASE_URL va BOT_TOKEN hali to'ldirilmagan."
  echo "   GitHub → Settings → Codespaces → Secrets ga qo'shing yoki backend/.env ni qo'lda to'ldiring."
  echo "   Keyin: npm run db:setup && npm start"
else
  echo "🗄️  Baza jadvallari..."
  npm run db:deploy --prefix backend || echo "⚠️ db:deploy xato berdi — DATABASE_URL ni tekshiring"
fi
echo "✅ Setup tugadi"
