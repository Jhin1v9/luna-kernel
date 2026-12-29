#!/bin/bash
set -e

REPO_URL="https://github.com/Jhin1v9/luna-kernel.git"
LUNA_DIR="${LUNA_DIR:-$HOME/.luna-kernel}"
BRIDGE_DIR="${BRIDGE_DIR:-$HOME/.luna-bridge}"

echo "🌙 Luna Installer — Nexo Digital"
echo ""

# Detect OS
if [[ "$OSTYPE" != "linux-gnu"* ]] && [[ "$OSTYPE" != "linux"* ]]; then
  echo "⚠️  Este instalador suporta apenas Linux/WSL no momento."
  echo "   Para Windows, use install.bat"
  exit 1
fi

# Check Node.js
check_node() {
  if command -v node >/dev/null 2>&1; then
    NODE_VERSION=$(node -v | sed 's/v//')
    MAJOR=$(echo "$NODE_VERSION" | cut -d. -f1)
    if [[ "$MAJOR" -ge 22 ]]; then
      echo "✅ Node.js v$NODE_VERSION encontrado"
      return 0
    fi
  fi
  return 1
}

install_node() {
  echo "📦 Instalando Node.js 24 LTS..."
  curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash -
  sudo apt-get install -y nodejs
}

if ! check_node; then
  read -p "Node.js v22+ não encontrado. Instalar? [s/N]: " ans
  if [[ "$ans" =~ ^[Ss]$ ]]; then
    install_node
  else
    echo "❌ Node.js é obrigatório. Abortando."
    exit 1
  fi
fi

# Check pnpm
if ! command -v pnpm >/dev/null 2>&1; then
  echo "📦 Instalando pnpm via corepack..."
  corepack enable
  corepack prepare pnpm@latest --activate
else
  echo "✅ pnpm encontrado"
fi

# Check PM2
if ! command -v pm2 >/dev/null 2>&1; then
  read -p "PM2 não encontrado. Instalar globalmente? [s/N]: " ans
  if [[ "$ans" =~ ^[Ss]$ ]]; then
    npm install -g pm2
  else
    echo "❌ PM2 é obrigatório. Abortando."
    exit 1
  fi
else
  echo "✅ PM2 encontrado"
fi

# Check cloudflared
if ! command -v cloudflared >/dev/null 2>&1; then
  echo "📦 Instalando cloudflared..."
  curl -L --output cloudflared.deb https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64.deb
  sudo dpkg -i cloudflared.deb || sudo apt-get install -f -y
  rm -f cloudflared.deb
else
  echo "✅ cloudflared encontrado"
fi

# Check Chrome/Chromium
if ! command -v google-chrome >/dev/null 2>&1 && ! command -v chromium >/dev/null 2>&1 && ! command -v chromium-browser >/dev/null 2>&1; then
  read -p "Google Chrome não encontrado. Instalar? [s/N]: " ans
  if [[ "$ans" =~ ^[Ss]$ ]]; then
    sudo apt-get update
    sudo apt-get install -y wget gnupg
    wget -q -O - https://dl.google.com/linux/linux_signing_key.pub | sudo gpg --dearmor -o /usr/share/keyrings/google-chrome.gpg
    sudo sh -c 'echo "deb [arch=amd64 signed-by=/usr/share/keyrings/google-chrome.gpg] http://dl.google.com/linux/chrome/deb/ stable main" > /etc/apt/sources.list.d/google-chrome.list'
    sudo apt-get update
    sudo apt-get install -y google-chrome-stable
  else
    echo "⚠️  Chrome é altamente recomendado. O login no Kimi pode não funcionar sem ele."
  fi
else
  echo "✅ Chrome/Chromium encontrado"
fi

# Clone or update repo
if [[ -d "$LUNA_DIR/.git" ]]; then
  echo "📁 Diretório $LUNA_DIR já existe."
  read -p "Atualizar repo existente? [s/N]: " ans
  if [[ "$ans" =~ ^[Ss]$ ]]; then
    cd "$LUNA_DIR"
    git pull origin main
  else
    echo "❌ Abortando para não sobrescrever $LUNA_DIR"
    exit 1
  fi
else
  if [[ -d "$LUNA_DIR" ]]; then
    echo "❌ $LUNA_DIR existe mas não é um repositório git."
    exit 1
  fi
  echo "📥 Clonando repositório em $LUNA_DIR..."
  git clone "$REPO_URL" "$LUNA_DIR"
fi

# Run Node installer (kernel + dashboard)
cd "$LUNA_DIR"
node install.cjs

# Deploy da ponte
echo ""
echo "🌉 Deploy da ponte..."
mkdir -p "$BRIDGE_DIR"
cp -r "$LUNA_DIR/bridge/"* "$BRIDGE_DIR/" 2>/dev/null || true
chmod +x "$BRIDGE_DIR/bridge.js" "$BRIDGE_DIR/ponte-status.sh" 2>/dev/null || true

# Gera .env da ponte se nao existir
if [[ ! -f "$BRIDGE_DIR/.env" ]]; then
  BRIDGE_TOKEN=$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")
  cat > "$BRIDGE_DIR/.env" <<EOF
BRIDGE_TOKEN=$BRIDGE_TOKEN
BRIDGE_PORT=8791
LUNA_TOOLS_PATH=$LUNA_DIR/apps/dashboard/node_modules/@luna/kernel/luna-tools.cjs
NODE_PATH=$LUNA_DIR/node_modules/.pnpm/pg@8.22.0/node_modules:$LUNA_DIR/node_modules
EOF
  echo "✅ Token da ponte gerado em $BRIDGE_DIR/.env"
else
  echo "✅ .env da ponte já existe"
fi

# Sobe a ponte no PM2
echo "🚀 Subindo ponte no PM2..."
pm2 start "$BRIDGE_DIR/bridge.js" --name luna-bridge2 2>/dev/null || pm2 restart luna-bridge2
pm2 save

# Sobe o tunel
echo "🌐 Subindo Cloudflare Tunnel..."
pkill -f "cloudflared tunnel" 2>/dev/null || true
sleep 1
nohup cloudflared tunnel --url http://localhost:8791 > "$BRIDGE_DIR/tunnel.log" 2>&1 &
sleep 8

# Pega a URL
TUNNEL_URL=$(grep -o 'https://[^ ]*trycloudflare.com' "$BRIDGE_DIR/tunnel.log" | tail -1)
if [[ -n "$TUNNEL_URL" ]]; then
  echo ""
  echo "✅ INSTALAÇÃO CONCLUÍDA!"
  echo ""
  echo "   Bridge:  http://localhost:8791"
  echo "   Tunnel:  $TUNNEL_URL"
  echo ""
  echo "   ⚠️  SALVE ESSA URL! Ela muda a cada reinicio do túnel."
  echo ""
  echo "   Token:   $(grep BRIDGE_TOKEN $BRIDGE_DIR/.env | cut -d= -f2)"
  echo ""
  echo "   Teste:   curl http://localhost:8791/health"
  echo ""
else
  echo "⚠️  URL do túnel não capturada ainda. Veja $BRIDGE_DIR/tunnel.log"
fi

exit 0
